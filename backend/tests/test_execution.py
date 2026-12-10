from __future__ import annotations

from pathlib import Path

import pytest
from sqlalchemy.orm import Session

from app.agents.investigation import classify
from app.config import Settings
from app.execution.drivers import FakeAndroidDriver
from app.execution.dsl import UnsafeActionError, validate_program
from app.execution.runner import ProgramExecutor
from app.execution.suite import run_suite
from app.models import (
    FailureCategory,
    Project,
    TestCase,
    TestResult,
    TestStatus,
    WorkflowRun,
)

LOGIN_PROGRAM = [
    {"action": "launch_app", "target": None, "value": "com.northwind.store"},
    {"action": "enter_text", "target": "password", "value": "demo1234"},
    {"action": "tap", "target": "login-submit"},
    {"action": "assert_visible", "target": "home", "expected": "Home is visible"},
]


class FlakyDriver(FakeAndroidDriver):
    def __init__(self) -> None:
        super().__init__()
        self.fail_next = True

    def tap(self, test_id: str) -> None:
        if test_id == "login-submit" and self.fail_next:
            self.fail_next = False
            raise TimeoutError("element did not appear")
        super().tap(test_id)


def setup_project(db: Session, tmp_path: Path) -> tuple[Project, WorkflowRun, Settings]:
    project = Project(slug="exec", name="Exec")
    db.add(project)
    db.commit()
    run = WorkflowRun(project_id=project.id, status="running", auto_approve=True)
    db.add(run)
    db.commit()
    settings = Settings(evidence_dir=tmp_path / "evidence", max_retries=1)
    return project, run, settings


def add_test(
    db: Session,
    project: Project,
    key: str,
    *,
    review_status: str = "approved",
    automation: list | None = None,
) -> TestCase:
    test = TestCase(
        project_id=project.id,
        key=key,
        title=key,
        review_status=review_status,
        automation=LOGIN_PROGRAM if automation is None else automation,
    )
    db.add(test)
    db.commit()
    return test


def test_unknown_action_is_rejected() -> None:
    with pytest.raises(UnsafeActionError):
        validate_program([{"action": "run_shell", "target": "rm -rf /"}])


def test_assertion_mismatch_produces_evidence(tmp_path: Path) -> None:
    driver = FakeAndroidDriver()
    executor = ProgramExecutor(
        driver,
        evidence_root=tmp_path,
        test_key="TC-ERR",
    )
    outcome = executor.run(
        [
            {"action": "launch_app", "value": "app"},
            {"action": "enter_text", "target": "password", "value": "short"},
            {"action": "tap", "target": "login-submit"},
            {"action": "assert_visible", "target": "home"},
        ]
    )

    assert outcome.status == "failed"
    assert outcome.steps[-1].status == "failed"
    assert outcome.screenshots
    assert (tmp_path / outcome.screenshots[0]).exists()


def test_locator_failure_classified_as_locator_issue(db_session: Session) -> None:
    result = TestResult(
        execution_id=1,
        test_case_id=1,
        status="failed",
        failure_summary="LookupError: Simulated element not found: checkout-total",
    )

    assessment = classify(result)

    assert assessment.category == FailureCategory.LOCATOR_ISSUE.value


def test_console_error_classified_as_app_defect(db_session: Session) -> None:
    result = TestResult(
        execution_id=1,
        test_case_id=1,
        status="failed",
        failure_summary="no results rendered",
        console_errors=["pageerror: Search pipeline failed: unsupported grapheme cluster"],
    )

    assessment = classify(result)

    assert assessment.category == FailureCategory.SUSPECTED_APP_DEFECT.value
    assert assessment.confidence == "high"


def test_retry_records_attempts_without_rewriting_evidence(
    db_session: Session, tmp_path: Path
) -> None:
    project, run, settings = setup_project(db_session, tmp_path)
    test = add_test(db_session, project, "TC-001")

    execution = run_suite(
        db_session, run, project, FlakyDriver(), selection=None, settings=settings
    )
    results = (
        db_session.query(TestResult)
        .filter_by(execution_id=execution.id)
        .order_by(TestResult.attempt)
        .all()
    )

    assert [result.attempt for result in results] == [1, 2]
    assert results[0].status == TestStatus.FAILED.value
    assert results[0].evidence["screenshots"]
    assert results[1].status == TestStatus.PASSED_AFTER_RETRY.value
    assert results[1].first_attempt is False
    assert execution.scheduled == 1
    assert db_session.get(TestCase, test.id) is not None


def test_rejected_test_is_skipped_with_reason(db_session: Session, tmp_path: Path) -> None:
    project, run, settings = setup_project(db_session, tmp_path)
    approved = add_test(db_session, project, "TC-002")
    rejected = add_test(db_session, project, "TC-003", review_status="rejected")

    execution = run_suite(
        db_session,
        run,
        project,
        FakeAndroidDriver(),
        selection={"mode": "ids", "ids": [approved.id, rejected.id]},
        settings=settings,
    )
    results = {
        result.test_case_id: result
        for result in db_session.query(TestResult).filter_by(execution_id=execution.id)
    }

    assert execution.scheduled == 2
    assert results[approved.id].status == TestStatus.PASSED.value
    assert results[rejected.id].status == TestStatus.SKIPPED.value
    assert "rejected" in (results[rejected.id].failure_summary or "")


def test_test_without_program_is_skipped(db_session: Session, tmp_path: Path) -> None:
    project, run, settings = setup_project(db_session, tmp_path)
    test = add_test(db_session, project, "TC-004", automation=[])

    execution = run_suite(
        db_session,
        run,
        project,
        FakeAndroidDriver(),
        selection={"mode": "ids", "ids": [test.id]},
        settings=settings,
    )
    result = db_session.query(TestResult).filter_by(execution_id=execution.id).one()

    assert result.status == TestStatus.SKIPPED.value
    assert "automation" in (result.failure_summary or "")
