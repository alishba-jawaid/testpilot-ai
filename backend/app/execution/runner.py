from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .drivers import DeviceDriver
from .dsl import validate_program


class AssertionFailed(AssertionError):
    pass


@dataclass
class StepOutcome:
    index: int
    action: str
    status: str
    expected: str | None = None
    actual: str | None = None
    screenshot_path: str | None = None
    log: str | None = None


@dataclass
class ExecutionOutcome:
    status: str
    steps: list[StepOutcome] = field(default_factory=list)
    duration_ms: int = 0
    console_errors: list[str] = field(default_factory=list)
    screenshots: list[str] = field(default_factory=list)
    failure_summary: str | None = None
    failure_kind: str | None = None


class ProgramExecutor:
    def __init__(
        self,
        driver: DeviceDriver,
        *,
        evidence_root: Path,
        test_key: str,
        timeout_ms: int = 8_000,
    ) -> None:
        self.driver = driver
        self.evidence_root = evidence_root
        self.test_key = test_key
        self.timeout_ms = timeout_ms

    def _screenshot(self, label: str) -> str:
        relative = f"{self.test_key}/{label}.png"
        self.driver.screenshot(self.evidence_root / relative)
        return relative

    def _assert_text_contains(self, actual: str, expected: str) -> None:
        if expected.lower() not in actual.lower():
            raise AssertionFailed(f"expected text containing {expected!r}, got {actual!r}")

    def run(self, program: list[dict[str, Any]]) -> ExecutionOutcome:
        import time

        steps = validate_program(program)
        outcomes: list[StepOutcome] = []
        screenshots: list[str] = []
        started = time.perf_counter()
        status = "passed"
        failure_summary = None
        failure_kind = None

        for index, step in enumerate(steps, start=1):
            action = step["action"]
            target = step.get("target")
            value = step.get("value")
            expected = step.get("expected")
            actual: str | None = None
            try:
                if action == "goto":
                    self.driver.goto(target or "")
                elif action == "launch_app":
                    self.driver.launch(value or target or "")
                elif action == "tap":
                    self.driver.tap(target or "")
                elif action == "enter_text":
                    self.driver.type(target or "", value or "")
                elif action == "swipe":
                    self.driver.swipe(value or "up")
                elif action == "press_back" or action == "back":
                    self.driver.back()
                elif action == "wait_for_element":
                    self.driver.wait_for(target or "", self.timeout_ms)
                elif action == "assert_visible":
                    if not self.driver.visible(target or ""):
                        raise AssertionFailed(f"element '{target}' is not visible")
                elif action == "assert_text":
                    actual = self.driver.text(target or "")
                    if actual.strip() != (value or "").strip():
                        raise AssertionFailed(f"expected {value!r}, got {actual!r}")
                elif action == "assert_text_contains":
                    actual = self.driver.text(target or "")
                    self._assert_text_contains(actual, value or "")
                elif action == "assert_matches":
                    import re

                    actual = self.driver.text(target or "")
                    if not re.search(value or "", actual):
                        raise AssertionFailed(f"text {actual!r} does not match /{value}/")
                elif action == "assert_equals":
                    actual = self.driver.text(target or "")
                    if actual.strip() != (value or "").strip():
                        raise AssertionFailed(f"expected {value!r}, got {actual!r}")
                elif action == "capture_screenshot":
                    relative = self._screenshot(f"step-{index}")
                    screenshots.append(relative)
                elif action in {"background_app", "restart_app"}:
                    if action == "restart_app":
                        self.driver.launch(value or "")
                else:  # pragma: no cover - validate_program prevents this
                    raise AssertionFailed(f"unsupported action {action}")
            except AssertionFailed as exc:
                status = "failed"
                failure_summary = str(exc)
                failure_kind = "assertion"
            except Exception as exc:  # noqa: BLE001 - driver errors become evidence
                status = "failed"
                failure_summary = f"{type(exc).__name__}: {exc}"
                failure_kind = "timeout" if "imeout" in type(exc).__name__ else "action"

            if status == "failed" and not any(s.screenshot_path for s in outcomes):
                try:
                    relative = self._screenshot(f"failure-{index}")
                    screenshots.append(relative)
                except Exception:  # noqa: BLE001 - evidence capture must not mask failure
                    relative = None
            else:
                relative = None

            outcomes.append(
                StepOutcome(
                    index=index,
                    action=action,
                    status=status if status == "failed" else "passed",
                    expected=expected or value,
                    actual=actual,
                    screenshot_path=relative,
                    log=None if status != "failed" else failure_summary,
                )
            )
            if status == "failed":
                break

        duration_ms = int((time.perf_counter() - started) * 1000)
        return ExecutionOutcome(
            status=status,
            steps=outcomes,
            duration_ms=duration_ms,
            console_errors=self.driver.console_errors(),
            screenshots=screenshots,
            failure_summary=failure_summary,
            failure_kind=failure_kind,
        )
