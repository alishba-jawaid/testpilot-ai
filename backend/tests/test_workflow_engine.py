from __future__ import annotations

from typing import Any

import pytest
from sqlalchemy.orm import Session

from app.agents.schemas import RequirementsOutput
from app.ai.base import Budget
from app.ai.factory import LLMClient
from app.ai.mock import MockProvider
from app.config import Settings
from app.models import NodeRun, Project, RunStatus, TestCase
from app.workflow.engine import (
    WorkflowContext,
    advance,
    approve,
    cancel,
    pause,
    resume,
    start_run,
)


def project(db: Session) -> Project:
    row = Project(slug="wf", name="Workflow", target_url="http://127.0.0.1:1/")
    db.add(row)
    db.commit()
    return row


def test_two_node_graph_records_node_runs(db_session: Session) -> None:
    row = project(db_session)
    run = start_run(db_session, row)
    seen: list[str] = []

    nodes = {
        "one": lambda ctx: seen.append("one") or {"value": 1},
        "two": lambda ctx: seen.append("two") or {"value": 2},
    }
    result = advance(db_session, run.id, nodes=nodes, settings=Settings())

    assert result.status == RunStatus.COMPLETED.value
    assert seen == ["one", "two"]
    assert db_session.query(NodeRun).filter_by(workflow_id=run.id).count() == 2
    assert result.state["node_outputs"]["two"] == {"value": 2}


def test_same_run_is_not_started_twice(db_session: Session) -> None:
    row = project(db_session)
    run = start_run(db_session, row)

    with pytest.raises(ValueError):
        start_run(db_session, row)

    assert run.status == RunStatus.QUEUED.value


def test_advance_on_completed_run_is_noop(db_session: Session) -> None:
    row = project(db_session)
    run = start_run(db_session, row)
    nodes = {"one": lambda ctx: {}}
    advance(db_session, run.id, nodes=nodes, settings=Settings())
    before = db_session.query(NodeRun).count()

    advance(db_session, run.id, nodes=nodes, settings=Settings())

    assert db_session.query(NodeRun).count() == before
    assert run.status == RunStatus.COMPLETED.value


def test_approval_gate_pauses_and_approval_resumes(db_session: Session) -> None:
    row = project(db_session)
    test = TestCase(project_id=row.id, key="TC-100", title="Pending", review_status="draft")
    db_session.add(test)
    db_session.commit()
    run = start_run(db_session, row)

    def make_test(ctx: WorkflowContext) -> dict[str, Any]:
        return {"created": 1}

    def gate(ctx: WorkflowContext) -> dict[str, Any]:
        ctx.state["pending_approval"] = {
            "tests": [{"id": test.id, "key": test.key, "title": test.title}]
        }
        return {"awaiting": 1}

    def after(ctx: WorkflowContext) -> dict[str, Any]:
        return {"ran": True}

    nodes = {"make": make_test, "gate": gate, "after": after}
    paused = advance(db_session, run.id, nodes=nodes, settings=Settings())

    assert paused.status == RunStatus.AWAITING_APPROVAL.value
    assert db_session.query(NodeRun).filter_by(workflow_id=run.id).count() == 2
    assert "after" not in paused.state["node_outputs"]

    finished = approve(
        db_session,
        run.id,
        [{"test_id": test.id, "decision": "approve"}],
        nodes=nodes,
        settings=Settings(),
    )

    assert finished.status == RunStatus.COMPLETED.value
    assert db_session.get(TestCase, test.id).review_status == "approved"
    assert finished.state["approvals"][0]["decision"] == "approve"


def test_cancel_prevents_further_nodes(db_session: Session) -> None:
    row = project(db_session)
    run = start_run(db_session, row)
    cancel(db_session, run.id)

    advance(db_session, run.id, nodes={"one": lambda ctx: {}}, settings=Settings())

    assert run.status == RunStatus.CANCELLED.value
    assert db_session.query(NodeRun).count() == 0


def test_resume_continues_from_checkpoint(db_session: Session) -> None:
    row = project(db_session)
    run = start_run(db_session, row)
    run.state = {
        "node_outputs": {"one": {"value": 1}},
        "pending_approval": None,
        "approvals": [],
    }
    run.status = RunStatus.RUNNING.value
    db_session.commit()

    executed: list[str] = []
    nodes = {
        "one": lambda ctx: executed.append("one") or {},
        "two": lambda ctx: executed.append("two") or {},
    }
    result = advance(db_session, run.id, nodes=nodes, settings=Settings())

    assert executed == ["two"]
    assert result.status == RunStatus.COMPLETED.value


def test_budget_exhaustion_pauses(db_session: Session) -> None:
    row = project(db_session)
    settings = Settings(max_llm_calls=1, max_tokens=100_000)
    run = start_run(db_session, row, settings=settings)

    def greedy(ctx: WorkflowContext) -> dict[str, Any]:
        import json

        payload = json.dumps({"requirements": []})
        ctx.llm.structured(RequirementsOutput, system="s", user=payload)
        ctx.llm.structured(RequirementsOutput, system="s", user=payload)
        return {}

    result = advance(db_session, run.id, nodes={"greedy": greedy}, settings=settings)

    assert result.status == RunStatus.PAUSED.value
    assert result.paused_reason is not None and result.paused_reason.startswith("budget")


def test_pause_and_resume(db_session: Session) -> None:
    row = project(db_session)
    run = start_run(db_session, row)
    pause(db_session, run.id)
    assert run.status == RunStatus.PAUSED.value

    resume(db_session, run.id)
    assert run.status == RunStatus.QUEUED.value


def test_context_exposes_llm_client(db_session: Session) -> None:
    row = project(db_session)
    ctx = WorkflowContext(
        session=db_session,
        run=start_run(db_session, row),
        project=row,
        settings=Settings(),
        llm=LLMClient(MockProvider(), Budget()),
        state={},
    )

    assert ctx.llm.provider.name == "mock"
