from __future__ import annotations

from datetime import timedelta

from sqlalchemy.orm import Session

from app.metrics.engine import compute_metrics
from app.models import (
    BenchmarkDefect,
    Defect,
    ExecutionRun,
    Project,
    Requirement,
    TestCase,
    TestResult,
    utcnow,
)


def base_project(db: Session, slug: str = "metrics") -> Project:
    project = Project(slug=slug, name=slug)
    db.add(project)
    db.commit()
    return project


def add_execution(
    db: Session, project: Project, *, scheduled: int, minutes: int = 0
) -> ExecutionRun:
    execution = ExecutionRun(
        project_id=project.id,
        scheduled=scheduled,
        status="completed",
        started_at=utcnow() + timedelta(minutes=minutes),
        finished_at=utcnow() + timedelta(minutes=minutes),
    )
    db.add(execution)
    db.commit()
    return execution


def add_test(
    db: Session, project: Project, key: str, *, requirements: list[str] | None = None
) -> TestCase:
    test = TestCase(
        project_id=project.id,
        key=key,
        title=key,
        requirement_keys=requirements or [],
        review_status="approved",
        automation=[{"action": "goto", "target": "index.html"}],
    )
    db.add(test)
    db.commit()
    return test


def add_result(
    db: Session,
    execution: ExecutionRun,
    test: TestCase,
    *,
    attempt: int = 1,
    status: str = "passed",
    duration_ms: int = 1200,
) -> TestResult:
    result = TestResult(
        execution_id=execution.id,
        test_case_id=test.id,
        attempt=attempt,
        status=status,
        first_attempt=attempt == 1,
        duration_ms=duration_ms,
    )
    db.add(result)
    db.commit()
    return result


def test_empty_dataset_has_undefined_rates(db_session: Session) -> None:
    project = base_project(db_session)

    metrics = compute_metrics(db_session, project.id)

    assert metrics["pass_rate"] is None
    assert metrics["first_attempt_pass_rate"] is None
    assert metrics["flake_rate"] is None
    assert metrics["precision"] is None
    assert metrics["recall"] is None
    assert metrics["counts"]["total_tests"] == 0
    assert metrics["release_readiness"]["status"] == "at_risk"


def test_all_blocked_leaves_pass_rate_undefined(db_session: Session) -> None:
    project = base_project(db_session)
    execution = add_execution(db_session, project, scheduled=3)
    for index in range(3):
        test = add_test(db_session, project, f"TC-{index}")
        add_result(db_session, execution, test, status="blocked")

    metrics = compute_metrics(db_session, project.id)

    assert metrics["pass_rate"] is None
    assert metrics["counts"]["blocked"] == 3
    assert metrics["counts"]["passed"] == 0


def test_retry_pass_sets_first_attempt_and_flake_rates(db_session: Session) -> None:
    project = base_project(db_session)
    execution = add_execution(db_session, project, scheduled=1)
    test = add_test(db_session, project, "TC-001")
    add_result(db_session, execution, test, attempt=1, status="failed")
    add_result(db_session, execution, test, attempt=2, status="passed_after_retry")

    metrics = compute_metrics(db_session, project.id)

    assert metrics["pass_rate"] == 1.0
    assert metrics["first_attempt_pass_rate"] == 0.0
    assert metrics["flake_rate"] == 1.0
    assert metrics["counts"]["passed"] == 1
    assert metrics["counts"]["failed"] == 0


def test_duplicate_results_collapse_to_latest_attempt(db_session: Session) -> None:
    project = base_project(db_session)
    execution = add_execution(db_session, project, scheduled=1)
    test = add_test(db_session, project, "TC-001")
    add_result(db_session, execution, test, attempt=1, status="failed")
    add_result(db_session, execution, test, attempt=2, status="failed")

    metrics = compute_metrics(db_session, project.id)

    assert metrics["counts"]["failed"] == 1
    assert metrics["counts"]["passed"] == 0


def test_coverage_uses_requirement_denominators(db_session: Session) -> None:
    project = base_project(db_session)
    db_session.add_all(
        [
            Requirement(project_id=project.id, key="REQ-001", title="a"),
            Requirement(project_id=project.id, key="REQ-002", title="b"),
        ]
    )
    db_session.commit()
    execution = add_execution(db_session, project, scheduled=1)
    test = add_test(db_session, project, "TC-001", requirements=["REQ-001"])
    add_result(db_session, execution, test, status="passed")

    metrics = compute_metrics(db_session, project.id)

    assert metrics["requirements_coverage"] == 0.5
    assert metrics["requirements_execution_coverage"] == 0.5
    assert metrics["automation_coverage"] == 1.0
    assert metrics["completion_rate"] == 1.0


def test_precision_only_counts_adjudicated_reports(db_session: Session) -> None:
    project = base_project(db_session)
    db_session.add_all(
        [
            Defect(project_id=project.id, key="DEF-001", summary="a", adjudication="confirmed"),
            Defect(project_id=project.id, key="DEF-002", summary="b", adjudication="rejected"),
            Defect(project_id=project.id, key="DEF-003", summary="c", adjudication="pending"),
            Defect(project_id=project.id, key="DEF-004", summary="d", adjudication="duplicate"),
        ]
    )
    db_session.commit()

    metrics = compute_metrics(db_session, project.id)

    assert metrics["precision"] == 0.5


def test_recall_requires_benchmark_ground_truth(db_session: Session) -> None:
    project = base_project(db_session)
    db_session.add(Defect(project_id=project.id, key="DEF-001", summary="login", feature="auth"))
    db_session.add_all(
        [
            BenchmarkDefect(project_id=project.id, key=f"D{i}", feature=feature)
            for i, feature in enumerate(["auth", "cart", "checkout", "orders", "search"], start=1)
        ]
    )
    db_session.commit()

    metrics = compute_metrics(db_session, project.id)

    assert metrics["recall"] == 0.2

    other = base_project(db_session, slug="other")
    assert compute_metrics(db_session, other.id)["recall"] is None


def test_open_critical_blocks_release_despite_full_pass_rate(db_session: Session) -> None:
    project = base_project(db_session)
    execution = add_execution(db_session, project, scheduled=1)
    test = add_test(db_session, project, "TC-001")
    add_result(db_session, execution, test, status="passed")
    db_session.add(
        Defect(
            project_id=project.id,
            key="DEF-900",
            summary="critical",
            severity="critical",
            status="open",
        )
    )
    db_session.commit()

    metrics = compute_metrics(db_session, project.id)

    assert metrics["pass_rate"] == 1.0
    assert metrics["release_readiness"]["status"] == "not_ready"
    assert metrics["counts"]["defects_critical"] == 1


def test_trend_reports_one_point_per_execution(db_session: Session) -> None:
    project = base_project(db_session)
    for index in range(3):
        execution = add_execution(db_session, project, scheduled=1, minutes=index)
        test = add_test(db_session, project, f"TC-{index}")
        add_result(db_session, execution, test, status="passed")

    metrics = compute_metrics(db_session, project.id)

    assert len(metrics["trend"]) == 3
    assert all(point["pass_rate"] == 1.0 for point in metrics["trend"])
