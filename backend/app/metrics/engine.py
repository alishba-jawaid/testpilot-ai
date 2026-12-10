from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import (
    BenchmarkDefect,
    Defect,
    ExecutionRun,
    MetricSnapshot,
    Requirement,
    Screen,
    TestCase,
    TestResult,
    TestStatus,
    utcnow,
)

PASSED = {TestStatus.PASSED.value, TestStatus.PASSED_AFTER_RETRY.value}
NOT_EXECUTED = {TestStatus.SKIPPED.value, TestStatus.NOT_RUN.value, TestStatus.BLOCKED.value}


def _rate(numerator: int, denominator: int) -> float | None:
    if denominator == 0:
        return None
    return round(numerator / denominator, 4)


def _latest_results(session: Session, execution_id: int) -> dict[int, TestResult]:
    results = list(
        session.scalars(
            select(TestResult)
            .where(TestResult.execution_id == execution_id)
            .order_by(TestResult.test_case_id, TestResult.attempt)
        )
    )
    latest: dict[int, TestResult] = {}
    for result in results:
        latest[result.test_case_id] = result
    return latest


def _first_attempts(session: Session, execution_id: int) -> dict[int, TestResult]:
    results = list(
        session.scalars(
            select(TestResult).where(
                TestResult.execution_id == execution_id, TestResult.attempt == 1
            )
        )
    )
    return {result.test_case_id: result for result in results}


def _execution_rates(session: Session, execution: ExecutionRun) -> tuple[int, int]:
    latest = _latest_results(session, execution.id)
    executed = sum(1 for result in latest.values() if result.status not in NOT_EXECUTED)
    passed = sum(1 for result in latest.values() if result.status in PASSED)
    return passed, executed


def latest_execution(session: Session, project_id: int) -> ExecutionRun | None:
    return session.scalars(
        select(ExecutionRun)
        .where(ExecutionRun.project_id == project_id)
        .order_by(ExecutionRun.started_at.desc(), ExecutionRun.id.desc())
        .limit(1)
    ).first()


def release_readiness(metrics: dict[str, Any], open_critical: int) -> dict[str, Any]:
    reasons: list[str] = []
    if open_critical > 0:
        reasons.append(f"{open_critical} open critical defect(s) block release")
        return {"status": "not_ready", "reasons": reasons}
    if metrics.get("pass_rate") is None:
        reasons.append("No executed results yet; pass rate is undefined")
        return {"status": "at_risk", "reasons": reasons}
    if metrics["pass_rate"] < 0.9:
        reasons.append(f"Pass rate {metrics['pass_rate'] * 100:.1f}% is below the 90% gate")
    if (metrics.get("blocked") or 0) > 0:
        reasons.append(f"{metrics['blocked']} test(s) blocked and unverified")
    if not reasons:
        reasons.append("No blocking defects; pass rate meets the gate")
        return {"status": "ready", "reasons": reasons}
    return {"status": "at_risk", "reasons": reasons}


def compute_metrics(
    session: Session, project_id: int, execution_id: int | None = None
) -> dict[str, Any]:
    requirements = list(
        session.scalars(select(Requirement).where(Requirement.project_id == project_id))
    )
    tests = list(session.scalars(select(TestCase).where(TestCase.project_id == project_id)))
    screens = list(session.scalars(select(Screen).where(Screen.project_id == project_id)))
    defects = list(session.scalars(select(Defect).where(Defect.project_id == project_id)))
    benchmarks = list(
        session.scalars(select(BenchmarkDefect).where(BenchmarkDefect.project_id == project_id))
    )

    execution: ExecutionRun | None = None
    if execution_id is not None:
        execution = session.get(ExecutionRun, execution_id)
    else:
        execution = latest_execution(session, project_id)

    latest = _latest_results(session, execution.id) if execution else {}
    firsts = _first_attempts(session, execution.id) if execution else {}

    passed = sum(1 for result in latest.values() if result.status in PASSED)
    failed = sum(1 for result in latest.values() if result.status == TestStatus.FAILED.value)
    blocked = sum(1 for result in latest.values() if result.status == TestStatus.BLOCKED.value)
    skipped = sum(1 for result in latest.values() if result.status == TestStatus.SKIPPED.value)
    errored = sum(1 for result in latest.values() if result.status == TestStatus.ERROR.value)
    not_run = sum(1 for result in latest.values() if result.status == TestStatus.NOT_RUN.value)
    executed = passed + failed + errored

    first_executed = sum(
        1 for result in firsts.values() if result.status not in {TestStatus.NOT_RUN.value}
    )
    first_passed = sum(1 for result in firsts.values() if result.status == TestStatus.PASSED.value)

    flaky = sum(
        1
        for test_id, result in latest.items()
        if result.status == TestStatus.PASSED_AFTER_RETRY.value
        and firsts.get(test_id) is not None
        and firsts[test_id].status == TestStatus.FAILED.value
    )

    open_defects = [defect for defect in defects if defect.status == "open"]
    open_critical = sum(1 for defect in open_defects if defect.severity == "critical")
    severity_distribution = {"low": 0, "medium": 0, "high": 0, "critical": 0}
    for defect in open_defects:
        severity_distribution[defect.severity] = severity_distribution.get(defect.severity, 0) + 1

    adjudicated = [defect for defect in defects if defect.adjudication in {"confirmed", "rejected"}]
    confirmed = sum(1 for defect in adjudicated if defect.adjudication == "confirmed")

    detected_benchmark = {defect.feature for defect in open_defects if defect.status == "open"}
    recall = (
        _rate(
            sum(1 for benchmark in benchmarks if benchmark.feature in detected_benchmark),
            len(benchmarks),
        )
        if benchmarks
        else None
    )

    test_requirement_keys = {key for test in tests for key in (test.requirement_keys or [])}
    executed_requirement_keys = {
        key
        for test in tests
        if latest.get(test.id) is not None and latest[test.id].status not in NOT_EXECUTED
        for key in (test.requirement_keys or [])
    }

    approved_tests = [test for test in tests if test.review_status == "approved"]
    automated = [test for test in approved_tests if test.automation]

    target_ids = {
        step.get("target")
        for test in tests
        for step in (test.steps or []) + (test.automation or [])
        if step.get("target")
    }
    covered_screens = 0
    for screen in screens:
        screen_ids = {
            element.get("test_id") for element in (screen.elements or []) if element.get("test_id")
        }
        if screen_ids & target_ids:
            covered_screens += 1

    scheduled = execution.scheduled if execution else 0
    completed = sum(1 for result in latest.values() if result.status not in NOT_EXECUTED)

    metrics: dict[str, Any] = {
        "pass_rate": _rate(passed, executed),
        "first_attempt_pass_rate": _rate(first_passed, first_executed),
        "completion_rate": _rate(completed, scheduled),
        "requirements_coverage": _rate(
            sum(1 for requirement in requirements if requirement.key in test_requirement_keys),
            len(requirements),
        ),
        "requirements_execution_coverage": _rate(
            sum(1 for requirement in requirements if requirement.key in executed_requirement_keys),
            len(requirements),
        ),
        "automation_coverage": _rate(len(automated), len(approved_tests)),
        "screen_coverage": _rate(covered_screens, len(screens)),
        "flake_rate": _rate(flaky, passed),
        "recall": recall,
        "precision": _rate(confirmed, len(adjudicated)),
        "counts": {
            "passed": passed,
            "failed": failed,
            "blocked": blocked,
            "skipped": skipped,
            "error": errored,
            "not_run": not_run,
            "total_tests": len(tests),
            "requirements": len(requirements),
            "defects_open": len(open_defects),
            "defects_critical": open_critical,
        },
        "severity_distribution": severity_distribution,
        "avg_duration_ms": int(sum(result.duration_ms for result in latest.values()) / len(latest))
        if latest
        else 0,
        "execution_id": execution.id if execution else None,
        "trend": _trend(session, project_id),
    }
    metrics["release_readiness"] = release_readiness(metrics, open_critical)
    return metrics


def _trend(session: Session, project_id: int, limit: int = 8) -> list[dict[str, Any]]:
    executions = list(
        session.scalars(
            select(ExecutionRun)
            .where(ExecutionRun.project_id == project_id)
            .order_by(ExecutionRun.started_at.desc(), ExecutionRun.id.desc())
            .limit(limit)
        )
    )
    points = []
    for execution in reversed(executions):
        passed, executed = _execution_rates(session, execution)
        started: datetime = execution.started_at
        points.append(
            {
                "date": started.date().isoformat(),
                "pass_rate": _rate(passed, executed),
                "executed": executed,
                "execution_id": execution.id,
            }
        )
    return points


def snapshot_metrics(
    session: Session,
    project_id: int,
    metrics: dict[str, Any],
    *,
    execution_id: int | None = None,
) -> MetricSnapshot:
    row = MetricSnapshot(
        project_id=project_id,
        execution_id=execution_id or metrics.get("execution_id"),
        metrics=metrics,
        computed_at=utcnow(),
    )
    session.add(row)
    session.commit()
    return row
