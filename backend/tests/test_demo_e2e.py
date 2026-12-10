from __future__ import annotations

from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.config import Settings
from app.execution.playwright_driver import PlaywrightWebDriver
from app.metrics.engine import compute_metrics
from app.models import (
    Base,
    BenchmarkDefect,
    Defect,
    ExecutionRun,
    Screen,
    TestResult,
    TestStatus,
    WorkflowRun,
)
from app.seed import seed_demo
from app.workflow.engine import advance, start_run

pytestmark = pytest.mark.slow


@pytest.fixture()
def session(tmp_path: Path) -> Session:
    engine = create_engine("sqlite://", future=True)
    Base.metadata.create_all(engine)
    with Session(engine, expire_on_commit=False) as db:
        yield db


def test_end_to_end_demo_detects_seeded_defects(
    session: Session, demo_server: str, tmp_path: Path
) -> None:
    settings = Settings(
        evidence_dir=tmp_path / "evidence",
        max_exploration_steps=12,
        max_exploration_depth=2,
        max_retries=0,
    )
    project = seed_demo(session, base_url=demo_server)
    project.target_url = demo_server
    session.commit()

    run = start_run(session, project, auto_approve=True, settings=settings)
    finished = advance(
        session,
        run.id,
        settings=settings,
        driver_factory=lambda _project: PlaywrightWebDriver(demo_server),
    )

    assert finished.status == "completed", finished.error
    screens = session.query(Screen).filter_by(project_id=project.id).all()
    assert len(screens) >= 5
    assert all(screen.screenshot_path for screen in screens)

    executions = session.query(ExecutionRun).filter_by(workflow_id=run.id).all()
    assert len(executions) == 1
    execution = executions[0]
    results = session.query(TestResult).filter_by(execution_id=execution.id).all()
    assert results

    executed = [
        result
        for result in results
        if result.status
        in {
            TestStatus.PASSED.value,
            TestStatus.FAILED.value,
            TestStatus.PASSED_AFTER_RETRY.value,
        }
    ]
    assert executed
    failed = [result for result in executed if result.status == TestStatus.FAILED.value]
    assert len(failed) >= 3

    evidence_root = settings.evidence_dir
    for result in executed:
        for relative in (result.evidence or {}).get("screenshots", []):
            assert (evidence_root / relative).exists(), relative

    defects = session.query(Defect).filter_by(project_id=project.id).all()
    assert len(defects) >= 3
    detected_features = {defect.feature for defect in defects}
    ground_truth = session.query(BenchmarkDefect).filter_by(project_id=project.id).all()
    detected = sum(1 for item in ground_truth if item.feature in detected_features)

    metrics = compute_metrics(session, project.id, execution.id)
    assert metrics["recall"] is not None
    assert metrics["recall"] >= 0.6
    assert detected >= 3
    assert metrics["precision"] is None  # nothing adjudicated yet
    assert metrics["pass_rate"] is not None
    assert metrics["release_readiness"]["status"] in {"at_risk", "not_ready"}

    workflow = session.get(WorkflowRun, run.id)
    assert workflow is not None
    assert workflow.tokens_used > 0
    assert {node.node for node in workflow.node_runs} == {
        "requirements",
        "exploration",
        "design",
        "edge_cases",
        "risk",
        "automation",
        "approval",
        "execution",
        "investigation",
        "reporting",
    }
