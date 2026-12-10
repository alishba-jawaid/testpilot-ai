from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import (
    Defect,
    ExecutionRun,
    FailureCategory,
    Severity,
    TestCase,
    TestResult,
    TestStatus,
    WorkflowRun,
)
from ..workflow.engine import WorkflowContext


@dataclass
class FailureAssessment:
    category: str
    confidence: str
    root_cause: str
    alternatives: list[str] = field(default_factory=list)


def classify(
    result: TestResult,
    *,
    retry_passed: bool = False,
    screen_paths: list[str] | None = None,
) -> FailureAssessment:
    summary = (result.failure_summary or "").lower()
    console = " ".join(result.console_errors or []).lower()

    if retry_passed:
        return FailureAssessment(
            FailureCategory.POTENTIAL_FLAKY_TEST.value,
            "medium",
            "The first attempt failed and a later attempt passed with identical inputs.",
            ["test data instability", "timing dependency"],
        )
    if "timeout" in summary or "timed out" in summary:
        return FailureAssessment(
            FailureCategory.ENVIRONMENT_FAILURE.value,
            "low",
            "The driver gave up waiting; the target may be slow or unavailable.",
            ["locator_issue", "potential_flaky_test"],
        )
    if "not visible" in summary or "did not appear" in summary or "not found" in summary:
        return FailureAssessment(
            FailureCategory.LOCATOR_ISSUE.value,
            "medium",
            "An expected element was absent from the rendered screen.",
            ["suspected_app_defect"],
        )
    if "expected" in summary and ("got" in summary or "does not match" in summary):
        if console:
            return FailureAssessment(
                FailureCategory.SUSPECTED_APP_DEFECT.value,
                "high",
                "Rendered value differs from the requirement while the page logged an error.",
                ["test_data_issue", "requirement_ambiguity"],
            )
        return FailureAssessment(
            FailureCategory.SUSPECTED_APP_DEFECT.value,
            "medium",
            "The page rendered but the observed value contradicted the expected value.",
            ["test_data_issue", "requirement_ambiguity"],
        )
    if console:
        return FailureAssessment(
            FailureCategory.SUSPECTED_APP_DEFECT.value,
            "high",
            f"The page raised an error during the interaction: {console[:180]}",
            ["automation_defect"],
        )
    if "unsafe" in summary or "allowlist" in summary:
        return FailureAssessment(
            FailureCategory.AUTOMATION_DEFECT.value,
            "high",
            "The compiled program contained an action outside the allowlist.",
            ["unknown"],
        )
    return FailureAssessment(
        FailureCategory.UNKNOWN.value,
        "low",
        "No decisive signal in the captured evidence.",
        ["suspected_app_defect", "environment_failure"],
    )


def _signature(feature: str, summary: str) -> str:
    normalised = re.sub(r"\d+", "#", (summary or "").lower())
    normalised = re.sub(r"\s+", " ", normalised).strip()
    return hashlib.sha1(f"{feature}|{normalised}".encode()).hexdigest()


def _latest_failures(session: Session, run: WorkflowRun) -> list[tuple[TestResult, TestCase]]:
    executions = list(
        session.scalars(select(ExecutionRun).where(ExecutionRun.workflow_id == run.id))
    )
    pairs: list[tuple[TestResult, TestCase]] = []
    for execution in executions:
        results = list(
            session.scalars(
                select(TestResult)
                .where(TestResult.execution_id == execution.id)
                .order_by(TestResult.test_case_id, TestResult.attempt)
            )
        )
        latest: dict[int, TestResult] = {}
        for result in results:
            latest[result.test_case_id] = result
        for test_id, result in latest.items():
            test = session.get(TestCase, test_id)
            if test is not None and result.status in {
                TestStatus.FAILED.value,
                TestStatus.ERROR.value,
            }:
                pairs.append((result, test))
    return pairs


def create_defects(session: Session, run: WorkflowRun) -> int:
    existing = {
        row.signature: row
        for row in session.scalars(select(Defect).where(Defect.project_id == run.project_id))
    }
    created = 0
    for result, test in _latest_failures(session, run):
        signature = _signature(test.feature, result.failure_summary or "")
        if signature in existing:
            defect = existing[signature]
            defect.evidence = list(defect.evidence or []) + [
                {
                    "test_result_id": result.id,
                    "screenshots": (result.evidence or {}).get("screenshots", []),
                }
            ]
            continue

        assessment = classify(result)
        next_index = len(existing) + created + 1
        severity = {
            "critical": Severity.CRITICAL.value,
            "high": Severity.HIGH.value,
            "medium": Severity.MEDIUM.value,
            "low": Severity.LOW.value,
        }.get(test.risk_level, Severity.MEDIUM.value)
        defect = Defect(
            project_id=run.project_id,
            key=f"DEF-{next_index:03d}",
            summary=f"{test.title} fails",
            description=result.failure_summary or "No failure summary recorded.",
            feature=test.feature,
            severity=severity,
            priority=test.priority,
            status="open",
            adjudication="pending",
            environment={"app_version": "", "driver": "recorded in execution"},
            steps=[f"{step.index}. {step.action}" for step in (result.steps or [])],
            expected=(result.steps[-1].expected if result.steps else None) or test.expected_final,
            actual=(result.steps[-1].actual if result.steps else None) or "see evidence",
            evidence=[
                {
                    "test_result_id": result.id,
                    "screenshots": (result.evidence or {}).get("screenshots", []),
                    "console_errors": result.console_errors,
                }
            ],
            test_case_id=test.id,
            requirement_keys=test.requirement_keys,
            root_cause=assessment.root_cause,
            confidence=assessment.confidence,
            next_action="Reproduce manually, then confirm or reject this report.",
            signature=signature,
        )
        session.add(defect)
        existing[signature] = defect
        created += 1
    session.commit()
    return created


def run_investigation(ctx: WorkflowContext) -> dict[str, Any]:
    executions = list(
        ctx.session.scalars(select(ExecutionRun).where(ExecutionRun.workflow_id == ctx.run.id))
    )
    classified = 0
    flakes = 0
    for execution in executions:
        results = list(
            ctx.session.scalars(
                select(TestResult)
                .where(TestResult.execution_id == execution.id)
                .order_by(TestResult.test_case_id, TestResult.attempt)
            )
        )
        by_test: dict[int, list[TestResult]] = {}
        for result in results:
            by_test.setdefault(result.test_case_id, []).append(result)
        for attempts in by_test.values():
            first = attempts[0]
            final = attempts[-1]
            retry_passed = (
                first.status == TestStatus.FAILED.value
                and final.status == TestStatus.PASSED_AFTER_RETRY.value
            )
            if retry_passed:
                assessment = classify(first, retry_passed=True)
                first.failure_category = assessment.category
                final.failure_category = assessment.category
                flakes += 1
            elif final.status == TestStatus.FAILED.value:
                assessment = classify(final)
                final.failure_category = assessment.category
                classified += 1
    ctx.session.commit()

    created = create_defects(ctx.session, ctx.run)
    return {
        "failed_classified": classified,
        "flake_candidates": flakes,
        "defects_created": created,
    }
