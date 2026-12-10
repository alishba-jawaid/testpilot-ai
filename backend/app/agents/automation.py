from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select

from ..execution.dsl import UnsafeActionError, validate_program
from ..models import TestCase
from ..workflow.engine import WorkflowContext
from .schemas import AutomationOutput

SYSTEM = (
    "You compile approved test steps into a restricted automation DSL. Allowed actions: "
    "goto, launch_app, tap, enter_text, swipe, press_back, wait_for_element, assert_visible, "
    "assert_text, assert_text_contains, assert_matches, assert_equals, capture_screenshot, "
    "background_app, restart_app. Only emit actions from that list. Never emit arbitrary "
    "code. Return only schema-valid JSON."
)


def run_automation(ctx: WorkflowContext) -> dict[str, Any]:
    tests = list(ctx.session.scalars(select(TestCase).where(TestCase.project_id == ctx.project.id)))
    compiled = 0
    rejected: list[dict[str, Any]] = []

    for test in tests:
        if not test.steps:
            rejected.append({"key": test.key, "reason": "no steps to compile"})
            continue
        payload = {
            "test": {
                "key": test.key,
                "title": test.title,
                "steps": test.steps,
                "expected_final": test.expected_final,
                "device_requirements": test.device_requirements,
            }
        }
        result = ctx.llm.structured(
            AutomationOutput, system=SYSTEM, user=json.dumps(payload), max_tokens=3_000
        )
        program = result.data["program"]
        try:
            validate_program(program)
        except UnsafeActionError as exc:
            rejected.append({"key": test.key, "reason": str(exc)})
            test.automation = None
            continue
        test.automation = program
        compiled += 1

    ctx.session.commit()
    return {"compiled": compiled, "rejected": rejected, "total": len(tests)}
