from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select

from ..models import Requirement, TestCase
from ..workflow.engine import WorkflowContext
from .schemas import RiskOutput

SYSTEM = (
    "You are a release risk analyst. Rank tests and requirements by business impact and "
    "probability. A critical open defect blocks release even when pass rate is 100%. "
    "Never invent defect data. Return only schema-valid JSON."
)


def run_risk(ctx: WorkflowContext) -> dict[str, Any]:
    requirements = list(
        ctx.session.scalars(select(Requirement).where(Requirement.project_id == ctx.project.id))
    )
    tests = list(ctx.session.scalars(select(TestCase).where(TestCase.project_id == ctx.project.id)))
    payload = {
        "requirements": [
            {"key": row.key, "risk": row.risk, "title": row.title} for row in requirements
        ],
        "tests": [
            {
                "key": row.key,
                "feature": row.feature,
                "risk_level": row.risk_level,
                "priority": row.priority,
                "requirement_keys": row.requirement_keys,
            }
            for row in tests
        ],
    }
    result = ctx.llm.structured(
        RiskOutput, system=SYSTEM, user=json.dumps(payload), max_tokens=3_000
    )
    ctx.state["risk_ranking"] = result.data["ranking"]
    ctx.state["release_gate"] = result.data["release_gate"]
    return {
        "ranked": len(result.data["ranking"]),
        "release_gate": result.data["release_gate"],
    }
