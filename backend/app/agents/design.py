from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select

from ..models import Requirement, Screen, TestCase
from ..workflow.engine import WorkflowContext
from .schemas import TestDesignOutput

SYSTEM = (
    "You are a senior test designer. Derive tests only from the supplied requirements and "
    "the discovered screen map. Use black-box techniques (equivalence partitioning, "
    "boundary values, decision tables, state transitions, error guessing). Target element "
    "test ids exactly as provided. Never assume business rules that are not in the input. "
    "Return only schema-valid JSON."
)


def build_payload(ctx: WorkflowContext) -> dict[str, Any]:
    requirements = list(
        ctx.session.scalars(select(Requirement).where(Requirement.project_id == ctx.project.id))
    )
    screens = list(ctx.session.scalars(select(Screen).where(Screen.project_id == ctx.project.id)))
    return {
        "requirements": [
            {
                "key": row.key,
                "title": row.title,
                "acceptance_criteria": row.acceptance_criteria,
                "risk": row.risk,
                "ambiguity_flags": row.ambiguity_flags,
            }
            for row in requirements
        ],
        "screens": [
            {
                "path": screen.path,
                "title": screen.title,
                "test_ids": [
                    element.get("test_id") for element in screen.elements if element.get("test_id")
                ],
            }
            for screen in screens
        ],
        "base_url": ctx.project.target_url,
        "known_dynamic_test_ids": (ctx.project.config or {}).get("dynamic_test_ids", []),
    }


def run_design(ctx: WorkflowContext) -> dict[str, Any]:
    payload = build_payload(ctx)
    result = ctx.llm.structured(
        TestDesignOutput, system=SYSTEM, user=json.dumps(payload), max_tokens=6_000
    )

    existing = {
        row.key: row
        for row in ctx.session.scalars(
            select(TestCase).where(TestCase.project_id == ctx.project.id)
        )
    }
    created = 0
    for draft in result.data["tests"]:
        row = existing.get(draft["key"])
        if row is None:
            row = TestCase(project_id=ctx.project.id, key=draft["key"], title=draft["title"])
            ctx.session.add(row)
            created += 1
        row.title = draft["title"]
        row.description = draft.get("description", "")
        row.requirement_keys = draft.get("requirement_keys", [])
        row.feature = draft.get("feature", "")
        row.category = draft.get("category", "functional")
        row.technique = draft.get("technique", "")
        row.priority = draft.get("priority", "P2")
        row.risk_level = draft.get("risk_level", "medium")
        row.preconditions = draft.get("preconditions", [])
        row.test_data = draft.get("test_data", {})
        row.steps = draft.get("steps", [])
        row.expected_final = draft.get("expected_final", "")
        row.automation_feasible = draft.get("automation_feasible", True)
        row.device_requirements = draft.get("device_requirements", [])
        row.assumptions = draft.get("assumptions", [])
        row.evidence_requirements = ["screenshot on failure", "step log"]
    ctx.session.commit()

    return {
        "count": len(result.data["tests"]),
        "created": created,
        "keys": [draft["key"] for draft in result.data["tests"]],
        "assumptions": result.data.get("assumptions", []),
    }
