from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import (
    ExecutionRun,
    Project,
    StepResult,
    TestCase,
    TestResult,
    TestStatus,
    WorkflowRun,
    utcnow,
)
from .drivers import DeviceDriver
from .runner import ExecutionOutcome, ProgramExecutor


def select_tests(
    session: Session, project: Project, selection: dict[str, Any] | None
) -> list[TestCase]:
    selection = selection or {"mode": "all_approved"}
    if selection.get("mode") == "ids" and selection.get("ids"):
        rows = list(
            session.scalars(
                select(TestCase).where(
                    TestCase.project_id == project.id,
                    TestCase.id.in_([int(item) for item in selection["ids"]]),
                )
            )
        )
    else:
        rows = list(
            session.scalars(
                select(TestCase).where(
                    TestCase.project_id == project.id,
                    TestCase.review_status == "approved",
                )
            )
        )
    return sorted(rows, key=lambda row: (row.priority, row.key))


def _skip_reason(test: TestCase, driver: DeviceDriver) -> str | None:
    if test.review_status != "approved":
        return f"test is {test.review_status}, not approved"
    if not test.automation:
        return "no compiled automation program"
    driver_name = getattr(driver, "name", "").lower()
    if "android" in (test.device_requirements or []) and "android" not in driver_name:
        return "requires an Android device; the active driver is web"
    return None


def _record(
    session: Session,
    execution: ExecutionRun,
    test: TestCase,
    *,
    attempt: int,
    status: str,
    duration_ms: int = 0,
    failure_category: str | None = None,
    failure_summary: str | None = None,
    console_errors: list[str] | None = None,
    evidence: dict[str, Any] | None = None,
    outcome: ExecutionOutcome | None = None,
) -> TestResult:
    result = TestResult(
        execution_id=execution.id,
        test_case_id=test.id,
        attempt=attempt,
        status=status,
        duration_ms=duration_ms,
        first_attempt=attempt == 1,
        failure_category=failure_category,
        failure_summary=failure_summary,
        console_errors=console_errors or [],
        evidence=evidence or {},
    )
    session.add(result)
    session.flush()
    if outcome is not None:
        for step in outcome.steps:
            session.add(
                StepResult(
                    test_result_id=result.id,
                    index=step.index,
                    action=step.action,
                    status=step.status,
                    expected=step.expected,
                    actual=step.actual,
                    screenshot_path=step.screenshot_path,
                    log=step.log,
                )
            )
    return result


def run_suite(
    session: Session,
    run: WorkflowRun,
    project: Project,
    driver: DeviceDriver,
    *,
    selection: dict[str, Any] | None = None,
    settings: Any,
) -> ExecutionRun:
    tests = select_tests(session, project, selection)
    execution = ExecutionRun(
        project_id=project.id,
        workflow_id=run.id,
        status="running",
        device={"driver": getattr(driver, "name", "unknown")},
        app_version=project.app_version,
        selection=selection or {"mode": "all_approved"},
        scheduled=len(tests),
    )
    session.add(execution)
    session.commit()
    session.refresh(execution)

    evidence_prefix = f"run-{execution.id}"
    attempts_allowed = max(1, int(settings.max_retries) + 1)

    for test in tests:
        reason = _skip_reason(test, driver)
        if reason is not None:
            _record(
                session,
                execution,
                test,
                attempt=1,
                status=TestStatus.SKIPPED.value,
                failure_summary=reason,
                evidence={"skipped_reason": reason},
            )
            session.commit()
            continue

        for attempt in range(1, attempts_allowed + 1):
            executor = ProgramExecutor(
                driver,
                evidence_root=settings.evidence_dir,
                test_key=f"{evidence_prefix}/{test.key}",
            )
            outcome = executor.run(test.automation or [])
            if outcome.status == "passed":
                status = (
                    TestStatus.PASSED.value if attempt == 1 else TestStatus.PASSED_AFTER_RETRY.value
                )
            else:
                status = TestStatus.FAILED.value
            failure_category = None
            if outcome.status == "failed":
                failure_category = "unknown"
            _record(
                session,
                execution,
                test,
                attempt=attempt,
                status=status,
                duration_ms=outcome.duration_ms,
                failure_category=failure_category,
                failure_summary=outcome.failure_summary,
                console_errors=outcome.console_errors,
                evidence={
                    "screenshots": outcome.screenshots,
                    "failure_kind": outcome.failure_kind,
                },
                outcome=outcome,
            )
            session.commit()
            if outcome.status == "passed":
                break

    results = list(
        session.scalars(select(TestResult).where(TestResult.execution_id == execution.id))
    )
    summary: dict[str, int] = {}
    for result in results:
        summary[result.status] = summary.get(result.status, 0) + 1
    execution.summary = summary
    execution.status = "completed"
    execution.finished_at = utcnow()
    session.commit()
    session.refresh(execution)
    return execution
