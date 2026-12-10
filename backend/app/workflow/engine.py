from __future__ import annotations

import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy.orm import Session

from ..ai.base import Budget, BudgetExceeded
from ..ai.factory import LLMClient, build_provider
from ..config import settings as default_settings
from ..models import NodeRun, Project, RunStatus, TestCase, WorkflowRun, utcnow

NODE_ORDER = [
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
]


@dataclass
class WorkflowContext:
    session: Session
    run: WorkflowRun
    project: Project
    settings: Any
    llm: LLMClient
    state: dict[str, Any] = field(default_factory=dict)
    driver_factory: Callable[[Project], Any] | None = None

    def output(self, name: str) -> dict[str, Any]:
        return (self.state.get("node_outputs") or {}).get(name, {})

    def make_driver(self) -> Any:
        if self.driver_factory is not None:
            return self.driver_factory(self.project)
        return default_driver_factory(self.project)


def default_driver_factory(project: Project) -> Any:
    if project.platform == "android":
        from ..execution.drivers import FakeAndroidDriver

        return FakeAndroidDriver()
    from ..execution.playwright_driver import PlaywrightWebDriver

    return PlaywrightWebDriver(project.target_url)


def default_nodes() -> dict[str, Callable[[WorkflowContext], dict[str, Any]]]:
    from .nodes import NODES

    return NODES


def _fresh_state(run: WorkflowRun) -> dict[str, Any]:
    state = dict(run.state or {})
    state.setdefault("node_outputs", {})
    state.setdefault("budget", {})
    state.setdefault("pending_approval", None)
    return state


def start_run(
    session: Session,
    project: Project,
    *,
    auto_approve: bool = False,
    selection: dict[str, Any] | None = None,
    actor: str = "api",
    settings: Any | None = None,
) -> WorkflowRun:
    settings = settings or default_settings
    active = (
        session.query(WorkflowRun)
        .filter(
            WorkflowRun.project_id == project.id,
            WorkflowRun.status.in_(
                [
                    RunStatus.QUEUED.value,
                    RunStatus.RUNNING.value,
                    RunStatus.PAUSED.value,
                    RunStatus.AWAITING_APPROVAL.value,
                ]
            ),
        )
        .first()
    )
    if active is not None:
        raise ValueError(f"workflow {active.id} is already active for this project")

    run = WorkflowRun(
        project_id=project.id,
        status=RunStatus.QUEUED.value,
        auto_approve=auto_approve,
        actor=actor,
        selection=selection or {"mode": "all_approved"},
        state={"node_outputs": {}, "pending_approval": None, "approvals": []},
        budget={
            "max_calls": settings.max_llm_calls,
            "max_tokens": settings.max_tokens,
            "calls": 0,
            "tokens": 0,
        },
    )
    session.add(run)
    session.commit()
    session.refresh(run)
    return run


def _save_state(session: Session, run: WorkflowRun, state: dict[str, Any]) -> None:
    run.state = {
        "node_outputs": dict(state.get("node_outputs") or {}),
        "pending_approval": state.get("pending_approval"),
        "approvals": list(state.get("approvals") or []),
        "notes": list(state.get("notes") or []),
    }
    session.add(run)
    session.commit()


def advance(
    session: Session,
    run_id: int,
    *,
    nodes: dict[str, Callable[[WorkflowContext], dict[str, Any]]] | None = None,
    settings: Any | None = None,
    driver_factory: Callable[[Project], Any] | None = None,
) -> WorkflowRun:
    settings = settings or default_settings
    nodes = nodes or default_nodes()
    order = list(nodes.keys())

    run = session.get(WorkflowRun, run_id)
    if run is None:
        raise LookupError(f"workflow {run_id} not found")
    if run.status in {
        RunStatus.COMPLETED.value,
        RunStatus.FAILED.value,
        RunStatus.CANCELLED.value,
        RunStatus.PAUSED.value,
        RunStatus.AWAITING_APPROVAL.value,
    }:
        return run

    project = session.get(Project, run.project_id)
    if project is None:
        run.status = RunStatus.FAILED.value
        run.error = "project no longer exists"
        session.commit()
        return run

    state = _fresh_state(run)
    run.status = RunStatus.RUNNING.value
    run.started_at = run.started_at or utcnow()
    session.commit()

    budget_state = dict(run.budget or {})
    budget = Budget(
        max_calls=int(budget_state.get("max_calls", settings.max_llm_calls)),
        max_tokens=int(budget_state.get("max_tokens", settings.max_tokens)),
        calls=int(budget_state.get("calls", 0)),
        tokens=int(budget_state.get("tokens", 0)),
    )
    provider = build_provider(settings)
    llm = LLMClient(provider, budget)
    ctx = WorkflowContext(
        session=session,
        run=run,
        project=project,
        settings=settings,
        llm=llm,
        state=state,
        driver_factory=driver_factory,
    )

    while True:
        session.refresh(run)
        if run.status in {
            RunStatus.CANCELLED.value,
            RunStatus.PAUSED.value,
            RunStatus.AWAITING_APPROVAL.value,
            RunStatus.FAILED.value,
        }:
            return run

        done = state.setdefault("node_outputs", {})
        name = next((candidate for candidate in order if candidate not in done), None)
        if name is None:
            run.status = RunStatus.COMPLETED.value
            run.current_node = None
            run.finished_at = utcnow()
            session.commit()
            return run

        run.current_node = name
        node_run = NodeRun(workflow_id=run.id, node=name, status="running")
        session.add(node_run)
        session.commit()

        started = time.perf_counter()
        tokens_before = llm.usage_total
        try:
            output = nodes[name](ctx)
        except BudgetExceeded as exc:
            node_run.status = "paused"
            node_run.error = str(exc)
            node_run.duration_ms = int((time.perf_counter() - started) * 1000)
            run.status = RunStatus.PAUSED.value
            run.paused_reason = f"budget: {exc}"
            run.budget = budget.snapshot()
            run.tokens_used = budget.tokens
            ctx.state["budget"] = budget.snapshot()
            _save_state(session, run, ctx.state)
            session.commit()
            return run
        except Exception as exc:  # noqa: BLE001 - any node failure is recorded
            node_run.status = "failed"
            node_run.error = f"{type(exc).__name__}: {exc}"
            node_run.duration_ms = int((time.perf_counter() - started) * 1000)
            run.status = RunStatus.FAILED.value
            run.error = f"{name}: {type(exc).__name__}: {exc}"
            run.finished_at = utcnow()
            run.budget = budget.snapshot()
            run.tokens_used = budget.tokens
            _save_state(session, run, ctx.state)
            session.commit()
            return run

        node_run.status = "completed"
        node_run.duration_ms = int((time.perf_counter() - started) * 1000)
        node_run.tokens = llm.usage_total - tokens_before
        node_run.output = dict(output or {})
        state["node_outputs"][name] = dict(output or {})
        state["budget"] = budget.snapshot()
        run.budget = budget.snapshot()
        run.tokens_used = budget.tokens
        _save_state(session, run, state)
        session.commit()

        if state.get("pending_approval") and not run.auto_approve:
            run.status = RunStatus.AWAITING_APPROVAL.value
            run.paused_reason = "human approval required"
            session.commit()
            return run

        if budget.exhausted() and any(
            candidate not in state["node_outputs"] for candidate in order
        ):
            run.status = RunStatus.PAUSED.value
            run.paused_reason = f"budget: {budget.exhausted()}"
            session.commit()
            return run


def pause(session: Session, run_id: int) -> WorkflowRun:
    run = session.get(WorkflowRun, run_id)
    if run is None:
        raise LookupError(run_id)
    if run.status in {RunStatus.QUEUED.value, RunStatus.RUNNING.value}:
        run.status = RunStatus.PAUSED.value
        run.paused_reason = run.paused_reason or "paused by operator"
        session.commit()
    return run


def resume(session: Session, run_id: int) -> WorkflowRun:
    run = session.get(WorkflowRun, run_id)
    if run is None:
        raise LookupError(run_id)
    if run.status in {RunStatus.PAUSED.value}:
        run.status = RunStatus.QUEUED.value
        run.paused_reason = None
        session.commit()
    return run


def cancel(session: Session, run_id: int) -> WorkflowRun:
    run = session.get(WorkflowRun, run_id)
    if run is None:
        raise LookupError(run_id)
    if run.status in {
        RunStatus.COMPLETED.value,
        RunStatus.FAILED.value,
        RunStatus.CANCELLED.value,
    }:
        return run
    run.status = RunStatus.CANCELLED.value
    run.finished_at = utcnow()
    run.paused_reason = "cancelled by operator"
    session.commit()
    return run


def approve(
    session: Session,
    run_id: int,
    decisions: list[dict[str, Any]],
    *,
    actor: str = "reviewer",
    settings: Any | None = None,
    nodes: dict[str, Callable[[WorkflowContext], dict[str, Any]]] | None = None,
    driver_factory: Callable[[Project], Any] | None = None,
) -> WorkflowRun:
    run = session.get(WorkflowRun, run_id)
    if run is None:
        raise LookupError(run_id)
    if run.status != RunStatus.AWAITING_APPROVAL.value:
        raise ValueError(f"workflow {run.id} is not awaiting approval")

    applied = []
    for decision in decisions:
        test = session.get(TestCase, int(decision["test_id"]))
        if test is None or test.project_id != run.project_id:
            raise ValueError(f"test {decision.get('test_id')} is not part of this project")
        verdict = decision.get("decision")
        if verdict not in {"approve", "reject"}:
            raise ValueError("decision must be 'approve' or 'reject'")
        test.review_status = "approved" if verdict == "approve" else "rejected"
        applied.append({"test_id": test.id, "decision": verdict, "actor": actor})

    state = _fresh_state(run)
    state["approvals"] = list(state.get("approvals") or []) + applied
    state["pending_approval"] = None
    _save_state(session, run, state)
    run.status = RunStatus.RUNNING.value
    run.paused_reason = None
    session.commit()

    return advance(
        session,
        run_id,
        nodes=nodes,
        settings=settings,
        driver_factory=driver_factory,
    )
