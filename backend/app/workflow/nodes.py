from __future__ import annotations

from typing import Any

from sqlalchemy import select

from ..models import TestCase
from .engine import NODE_ORDER, WorkflowContext


def requirements_node(ctx: WorkflowContext) -> dict[str, Any]:
    from ..agents.requirements import run_requirements

    return run_requirements(ctx)


def exploration_node(ctx: WorkflowContext) -> dict[str, Any]:
    from ..agents.exploration import run_exploration

    return run_exploration(ctx)


def design_node(ctx: WorkflowContext) -> dict[str, Any]:
    from ..agents.design import run_design

    return run_design(ctx)


def edge_cases_node(ctx: WorkflowContext) -> dict[str, Any]:
    from ..agents.edge_cases import run_edge_cases

    return run_edge_cases(ctx)


def risk_node(ctx: WorkflowContext) -> dict[str, Any]:
    from ..agents.risk import run_risk

    return run_risk(ctx)


def automation_node(ctx: WorkflowContext) -> dict[str, Any]:
    from ..agents.automation import run_automation

    return run_automation(ctx)


def approval_node(ctx: WorkflowContext) -> dict[str, Any]:
    tests = list(
        ctx.session.scalars(
            select(TestCase).where(
                TestCase.project_id == ctx.project.id,
                TestCase.review_status == "draft",
            )
        )
    )
    if ctx.run.auto_approve:
        for test in tests:
            test.review_status = "approved"
        ctx.session.commit()
        ctx.state["pending_approval"] = None
        return {"approved": len(tests), "auto_approve": True}

    ctx.state["pending_approval"] = {
        "tests": [{"id": test.id, "key": test.key, "title": test.title} for test in tests],
        "count": len(tests),
    }
    return {"awaiting": len(tests), "auto_approve": False}


def execution_node(ctx: WorkflowContext) -> dict[str, Any]:
    from ..execution.suite import run_suite

    driver = ctx.make_driver()
    try:
        execution = run_suite(
            ctx.session,
            ctx.run,
            ctx.project,
            driver,
            selection=ctx.run.selection,
            settings=ctx.settings,
        )
    finally:
        driver.close()
    return {"execution_id": execution.id, "scheduled": execution.scheduled, **execution.summary}


def investigation_node(ctx: WorkflowContext) -> dict[str, Any]:
    from ..agents.investigation import run_investigation

    return run_investigation(ctx)


def reporting_node(ctx: WorkflowContext) -> dict[str, Any]:
    from ..metrics.engine import compute_metrics, snapshot_metrics

    metrics = compute_metrics(ctx.session, ctx.project.id)
    snapshot_metrics(ctx.session, ctx.project.id, metrics, execution_id=None)
    return {"metrics": metrics}


NODES = {
    "requirements": requirements_node,
    "exploration": exploration_node,
    "design": design_node,
    "edge_cases": edge_cases_node,
    "risk": risk_node,
    "automation": automation_node,
    "approval": approval_node,
    "execution": execution_node,
    "investigation": investigation_node,
    "reporting": reporting_node,
}

assert list(NODES.keys()) == NODE_ORDER, "NODES must follow NODE_ORDER"
