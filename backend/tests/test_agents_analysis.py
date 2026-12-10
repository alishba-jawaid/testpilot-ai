from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.agents import design, edge_cases, requirements, risk
from app.agents.automation import run_automation
from app.ai.base import Budget
from app.ai.factory import LLMClient
from app.ai.mock import MockProvider
from app.config import Settings
from app.models import EdgeCase, Requirement, Screen, TestCase
from app.seed import seed_demo
from app.workflow.engine import WorkflowContext, start_run

SCREEN_ELEMENTS: dict[str, list[str]] = {
    "/index.html": ["email", "password", "login-submit", "login-error", "nav-catalog"],
    "/catalog.html": ["product-add", "nav-cart", "nav-orders", "nav-search"],
    "/checkout.html": ["coupon", "coupon-apply", "checkout-submit"],
    "/orders.html": ["order-date"],
    "/search.html": ["search-input", "search-submit"],
}


def make_context(db: Session, settings: Settings | None = None) -> WorkflowContext:
    settings = settings or Settings()
    project = seed_demo(db)
    for index, (path, test_ids) in enumerate(SCREEN_ELEMENTS.items()):
        db.add(
            Screen(
                project_id=project.id,
                path=path,
                title=path,
                signature=f"sig-{index}",
                elements=[
                    {"role": "button", "name": test_id, "test_id": test_id, "tag": "button"}
                    for test_id in test_ids
                ],
            )
        )
    db.commit()
    run = start_run(db, project, auto_approve=True)
    return WorkflowContext(
        session=db,
        run=run,
        project=project,
        settings=settings,
        llm=LLMClient(MockProvider(), Budget()),
        state={
            "node_outputs": {},
            "pending_approval": None,
            "approvals": [],
            "budget": {},
        },
    )


def test_requirements_agent_preserves_ambiguity(db_session: Session) -> None:
    ctx = make_context(db_session)
    output = requirements.run_requirements(ctx)

    rows = db_session.query(Requirement).all()
    assert output["count"] == 6
    assert len(rows) == 6
    assert any("lockout" in flag.lower() for row in rows for flag in (row.ambiguity_flags or []))
    assert not any(row.key == "REQ-007" for row in rows)


def test_design_produces_boundary_tests_with_known_targets(db_session: Session) -> None:
    ctx = make_context(db_session)
    requirements.run_requirements(ctx)
    output = design.run_design(ctx)

    tests = db_session.query(TestCase).all()
    keys = [test.key for test in tests]
    assert output["count"] >= 12
    assert len(keys) == len(set(keys))

    known = set((ctx.project.config or {}).get("dynamic_test_ids", []))
    for screen in db_session.query(Screen).all():
        known |= {element["test_id"] for element in screen.elements if element.get("test_id")}

    element_actions = {
        "tap",
        "enter_text",
        "wait_for_element",
        "assert_visible",
        "assert_text",
        "assert_text_contains",
        "assert_matches",
        "assert_equals",
    }
    targets = {
        step.get("target")
        for test in tests
        for step in (test.steps or [])
        if step.get("target") and step.get("action") in element_actions
    }
    unknown = targets - known
    assert unknown == set(), f"designer invented targets: {sorted(unknown)}"

    boundary = next(test for test in tests if test.key == "TC-003")
    assert "Pass123" in str(boundary.test_data)
    assert boundary.steps[-1]["action"] == "assert_text_contains"


def test_edge_cases_cover_mobile_and_input_risks(db_session: Session) -> None:
    ctx = make_context(db_session)
    requirements.run_requirements(ctx)
    design.run_design(ctx)
    output = edge_cases.run_edge_cases(ctx)

    cases = db_session.query(EdgeCase).all()
    titles = " ".join(case.title.lower() for case in cases)
    assert output["count"] >= 10
    assert "rotation" in titles
    assert "offline" in titles
    assert "emoji" in titles
    assert "coupon" in titles
    assert all(0.0 <= case.risk_score <= 1.0 for case in cases)


def test_risk_ranks_checkout_above_cosmetic(db_session: Session) -> None:
    ctx = make_context(db_session)
    requirements.run_requirements(ctx)
    design.run_design(ctx)
    risk.run_risk(ctx)

    ranking: list[dict[str, Any]] = ctx.state["risk_ranking"]
    order = [item["ref"] for item in ranking]
    assert order.index("TC-008") < order.index("TC-011")
    assert ctx.state["release_gate"]["policy"] == "critical defects block release"


def test_automation_compiles_allowlisted_programs(db_session: Session) -> None:
    ctx = make_context(db_session)
    requirements.run_requirements(ctx)
    design.run_design(ctx)
    output = run_automation(ctx)

    tests = db_session.query(TestCase).all()
    assert output["compiled"] >= 12
    assert output["rejected"] == []
    assert all(test.automation for test in tests)
