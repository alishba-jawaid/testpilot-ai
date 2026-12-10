from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select

from ..models import Requirement
from ..workflow.engine import WorkflowContext
from .schemas import RequirementsOutput

SYSTEM = (
    "You are a senior QA analyst. Normalise requirements, keep acceptance criteria "
    "verbatim in meaning, never invent business rules. Put anything unspecified into "
    "ambiguity_flags. Return only schema-valid JSON."
)


def run_requirements(ctx: WorkflowContext) -> dict[str, Any]:
    rows = list(
        ctx.session.scalars(select(Requirement).where(Requirement.project_id == ctx.project.id))
    )
    payload = {
        "requirements": [
            {
                "key": row.key,
                "title": row.title,
                "story": row.story,
                "acceptance_criteria": row.acceptance_criteria,
                "type": row.type,
                "risk": row.risk,
                "ambiguity_flags": row.ambiguity_flags,
                "assumptions": row.assumptions,
            }
            for row in rows
        ]
    }
    result = ctx.llm.structured(
        RequirementsOutput, system=SYSTEM, user=json.dumps(payload), max_tokens=2_000
    )
    existing = {row.key: row for row in rows}
    created = 0
    for draft in result.data["requirements"]:
        row = existing.get(draft["key"])
        if row is None:
            row = Requirement(project_id=ctx.project.id, key=draft["key"], title=draft["title"])
            ctx.session.add(row)
            created += 1
        row.title = draft["title"]
        row.story = draft.get("story", "")
        row.acceptance_criteria = draft.get("acceptance_criteria", [])
        row.type = draft.get("type", "functional")
        row.risk = draft.get("risk", "medium")
        row.ambiguity_flags = draft.get("ambiguity_flags", [])
        row.assumptions = draft.get("assumptions", [])
    ctx.session.commit()
    return {
        "count": len(result.data["requirements"]),
        "created": created,
        "ambiguities": result.data.get("ambiguities", []),
        "assumptions": result.data.get("assumptions", []),
    }
