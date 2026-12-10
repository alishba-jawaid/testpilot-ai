from __future__ import annotations

from typing import Any

ALLOWED_ACTIONS = frozenset(
    {
        "goto",
        "launch_app",
        "tap",
        "enter_text",
        "swipe",
        "press_back",
        "wait_for_element",
        "assert_visible",
        "assert_text",
        "assert_text_contains",
        "assert_matches",
        "assert_equals",
        "capture_screenshot",
        "background_app",
        "restart_app",
    }
)

ELEMENT_ACTIONS = frozenset(
    {
        "tap",
        "enter_text",
        "wait_for_element",
        "assert_visible",
        "assert_text",
        "assert_text_contains",
        "assert_matches",
        "assert_equals",
    }
)

DESTRUCTIVE_ACTIONS = frozenset({"purchase", "delete_account", "send_external"})


class UnsafeActionError(ValueError):
    pass


def validate_program(steps: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if not steps:
        raise UnsafeActionError("Automation program is empty")
    validated: list[dict[str, Any]] = []
    for index, step in enumerate(steps, start=1):
        action = step.get("action")
        if action not in ALLOWED_ACTIONS:
            raise UnsafeActionError(f"Step {index}: action '{action}' is not allowlisted")
        if action in ELEMENT_ACTIONS and not step.get("target"):
            raise UnsafeActionError(f"Step {index}: '{action}' requires a target")
        validated.append(
            {
                "action": action,
                "target": step.get("target"),
                "value": step.get("value"),
                "expected": step.get("expected"),
            }
        )
    return validated


def pytest_snippet(program: list[dict[str, Any]]) -> str:
    lines = [
        "# Generated artifact. Review before use; the server never executes this file.",
        "def test_generated(mobile):",
    ]
    for step in program:
        args = ", ".join(
            part
            for part in [
                step.get("target") and f"target={step['target']!r}",
                step.get("value") and f"value={step['value']!r}",
            ]
            if part
        )
        lines.append(f"    mobile.{step['action']}({args})")
    return "\n".join(lines)
