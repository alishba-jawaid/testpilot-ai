from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select

from ..models import EdgeCase, Requirement, TestCase
from ..workflow.engine import WorkflowContext
from .schemas import EdgeCasesOutput

SYSTEM = (
    "You are a risk-focused exploratory tester. Generate edge cases and adversarial "
    "scenarios, including mobile lifecycle, accessibility, offline, and localization. "
    "These are hypotheses, not confirmed defects. Include a risk score in [0,1] and a "
    "rationale. Return only schema-valid JSON."
)


def run_edge_cases(ctx: WorkflowContext) -> dict[str, Any]:
    requirements = list(
        ctx.session.scalars(select(Requirement).where(Requirement.project_id == ctx.project.id))
    )
    tests = list(ctx.session.scalars(select(TestCase).where(TestCase.project_id == ctx.project.id)))
    payload = {
        "requirements": [
            {"key": row.key, "title": row.title, "risk": row.risk} for row in requirements
        ],
        "features": sorted({row.feature for row in tests if row.feature}),
        "platform": ctx.project.platform,
    }
    result = ctx.llm.structured(
        EdgeCasesOutput, system=SYSTEM, user=json.dumps(payload), max_tokens=4_000
    )

    existing = {
        row.key: row
        for row in ctx.session.scalars(
            select(EdgeCase).where(EdgeCase.project_id == ctx.project.id)
        )
    }
    for draft in result.data["edge_cases"]:
        row = existing.get(draft["key"])
        if row is None:
            row = EdgeCase(project_id=ctx.project.id, key=draft["key"], title=draft["title"])
            ctx.session.add(row)
        row.title = draft["title"]
        row.category = draft.get("category", "")
        row.risk = draft.get("risk", "medium")
        row.risk_score = float(draft.get("risk_score", 0.5))
        row.rationale = draft.get("rationale", "")
        row.impact = draft.get("impact", "")
        row.probability = draft.get("probability", "medium")
        row.proposed_test = draft.get("proposed_test", "")
        row.automation_feasible = draft.get("automation_feasible", True)
        row.requirement_keys = draft.get("requirement_keys", [])
        row.assumptions = draft.get("assumptions", [])
    ctx.session.commit()
    return {
        "count": len(result.data["edge_cases"]),
        "assumptions": result.data.get("assumptions", []),
    }
