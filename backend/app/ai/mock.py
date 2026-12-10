"""Deterministic, input-derived provider used for offline development and tests.

It is deliberately demo-aware: the benchmark storefront needs domain rules to produce
executable tests offline. It makes no claim of generalising to arbitrary applications.
"""

from __future__ import annotations

import json
import time
from typing import Any, TypeVar

from pydantic import BaseModel

from ..agents.schemas import (
    AutomationOutput,
    EdgeCaseDraft,
    EdgeCasesOutput,
    RankedItem,
    RequirementDraft,
    RequirementsOutput,
    RiskOutput,
    StepDraft,
    TestDesignOutput,
    TestDraft,
)
from .base import Capabilities, LLMResult, Usage

T = TypeVar("T", bound=BaseModel)


def _steps(*items: tuple[str, str | None, str | None, str | None]) -> list[StepDraft]:
    return [StepDraft(action=a, target=t, value=v, expected=e) for a, t, v, e in items]


def _login_tests() -> list[TestDraft]:
    goto_login = ("goto", "index.html", None, None)
    return [
        TestDraft(
            key="TC-001",
            title="Valid credentials sign the user in",
            description="Registered user logs in and reaches the catalog.",
            requirement_keys=["REQ-001"],
            feature="auth",
            category="functional",
            technique="positive",
            priority="P0",
            risk_level="critical",
            steps=_steps(
                goto_login,
                ("enter_text", "email", "demo@testpilot.dev", None),
                ("enter_text", "password", "demo1234", None),
                ("tap", "login-submit", None, None),
                ("wait_for_element", "nav-catalog", None, None),
                ("assert_visible", "nav-catalog", None, "Catalog is visible"),
            ),
            expected_final="The user lands on the catalog.",
        ),
        TestDraft(
            key="TC-002",
            title="Wrong password is rejected",
            description="A registered email with a wrong password must not sign in.",
            requirement_keys=["REQ-001"],
            feature="auth",
            category="negative",
            technique="equivalence_partitioning",
            priority="P0",
            risk_level="critical",
            steps=_steps(
                goto_login,
                ("enter_text", "email", "demo@testpilot.dev", None),
                ("enter_text", "password", "wrongpass", None),
                ("tap", "login-submit", None, None),
                ("assert_text_contains", "login-error", "invalid", None),
            ),
            expected_final="An error is shown and no session is created.",
        ),
        TestDraft(
            key="TC-003",
            title="Seven-character password is rejected",
            description="Boundary just below the minimum password length.",
            requirement_keys=["REQ-001", "REQ-002"],
            feature="auth",
            category="boundary",
            technique="boundary_value_analysis",
            priority="P0",
            risk_level="high",
            test_data={"password": "Pass123"},
            steps=_steps(
                goto_login,
                ("enter_text", "email", "demo@testpilot.dev", None),
                ("enter_text", "password", "Pass123", None),
                ("tap", "login-submit", None, None),
                ("assert_text_contains", "login-error", "at least", None),
            ),
            expected_final="The password policy rejects a 7-character password.",
        ),
        TestDraft(
            key="TC-004",
            title="Eight-character password is accepted",
            description="Boundary at the minimum password length.",
            requirement_keys=["REQ-002"],
            feature="auth",
            category="boundary",
            technique="boundary_value_analysis",
            priority="P1",
            risk_level="medium",
            test_data={"password": "Pass1234"},
            steps=_steps(
                goto_login,
                ("enter_text", "email", "demo@testpilot.dev", None),
                ("enter_text", "password", "Pass1234", None),
                ("tap", "login-submit", None, None),
                ("wait_for_element", "nav-catalog", None, None),
            ),
            expected_final="An 8-character password is accepted.",
        ),
        TestDraft(
            key="TC-005",
            title="Empty email is rejected",
            description="Submitting with an empty email must show validation.",
            requirement_keys=["REQ-001"],
            feature="auth",
            category="negative",
            technique="boundary_value_analysis",
            priority="P1",
            risk_level="high",
            steps=_steps(
                goto_login,
                ("enter_text", "password", "demo1234", None),
                ("tap", "login-submit", None, None),
                ("assert_text_contains", "login-error", "required", None),
            ),
            expected_final="Validation blocks the submission.",
        ),
        TestDraft(
            key="TC-006",
            title="Unregistered account is rejected",
            description="An unknown email must not authenticate.",
            requirement_keys=["REQ-001"],
            feature="auth",
            category="negative",
            technique="equivalence_partitioning",
            priority="P1",
            risk_level="high",
            steps=_steps(
                goto_login,
                ("enter_text", "email", "someone@example.com", None),
                ("enter_text", "password", "demo1234", None),
                ("tap", "login-submit", None, None),
                ("assert_text_contains", "login-error", "invalid", None),
            ),
            expected_final="No session is created for an unknown account.",
        ),
        TestDraft(
            key="TC-007",
            title="Backgrounding the app preserves the session",
            description="Android lifecycle scenario executed on the simulated driver.",
            requirement_keys=["REQ-001"],
            feature="auth",
            category="mobile_lifecycle",
            technique="state_transition",
            priority="P2",
            risk_level="medium",
            device_requirements=["android"],
            automation_feasible=True,
            assumptions=["Session persistence duration is unspecified"],
            steps=_steps(
                ("launch_app", None, None, None),
                ("background_app", None, None, None),
                ("restart_app", None, None, None),
                ("assert_visible", "home", None, "Session survives backgrounding"),
            ),
            expected_final="The user returns to the signed-in state.",
        ),
    ]


def _cart_tests() -> list[TestDraft]:
    return [
        TestDraft(
            key="TC-008",
            title="Cart total includes shipping",
            description="Total must equal subtotal plus the flat 5.00 fee.",
            requirement_keys=["REQ-003"],
            feature="cart",
            category="functional",
            technique="decision_table",
            priority="P0",
            risk_level="critical",
            steps=_steps(
                ("goto", "catalog.html", None, None),
                ("tap", "product-add", None, None),
                ("goto", "cart.html", None, None),
                ("wait_for_element", "cart-total", None, None),
                ("assert_text", "cart-subtotal", "$42.00", None),
                ("assert_text", "cart-shipping", "$5.00", None),
                ("assert_text", "cart-total", "$47.00", None),
            ),
            expected_final="The cart total is 47.00.",
        ),
        TestDraft(
            key="TC-009",
            title="Subtotal for two different products",
            description="Line totals feed the subtotal correctly.",
            requirement_keys=["REQ-003"],
            feature="cart",
            category="functional",
            technique="equivalence_partitioning",
            priority="P2",
            risk_level="high",
            steps=_steps(
                ("goto", "catalog.html", None, None),
                ("tap", "product-add", None, None),
                ("tap", "product-add", None, None),
                ("goto", "cart.html", None, None),
                ("assert_text_contains", "cart-subtotal", "$", None),
            ),
            expected_final="Subtotal reflects every added line item.",
        ),
    ]


def _checkout_tests() -> list[TestDraft]:
    return [
        TestDraft(
            key="TC-010",
            title="Empty coupon shows a validation error",
            description="Applying an empty discount code must be rejected with feedback.",
            requirement_keys=["REQ-004"],
            feature="checkout",
            category="negative",
            technique="boundary_value_analysis",
            priority="P1",
            risk_level="medium",
            steps=_steps(
                ("goto", "checkout.html", None, None),
                ("tap", "coupon-apply", None, None),
                ("assert_text_contains", "coupon-error", "required", None),
            ),
            expected_final="A validation message is shown next to the coupon field.",
        )
    ]


def _order_tests() -> list[TestDraft]:
    return [
        TestDraft(
            key="TC-011",
            title="Order dates use ISO format",
            description="Order history dates must match YYYY-MM-DD.",
            requirement_keys=["REQ-005"],
            feature="orders",
            category="data_format",
            technique="error_guessing",
            priority="P2",
            risk_level="low",
            steps=_steps(
                ("goto", "orders.html", None, None),
                ("wait_for_element", "order-date", None, None),
                ("assert_matches", "order-date", r"^\d{4}-\d{2}-\d{2}$", None),
            ),
            expected_final="Every order date renders in ISO format.",
        )
    ]


def _search_tests() -> list[TestDraft]:
    return [
        TestDraft(
            key="TC-012",
            title="Search returns matching products",
            description="A normal query renders matching results.",
            requirement_keys=["REQ-006"],
            feature="search",
            category="functional",
            technique="positive",
            priority="P2",
            risk_level="medium",
            steps=_steps(
                ("goto", "search.html", None, None),
                ("enter_text", "search-input", "keyboard", None),
                ("tap", "search-submit", None, None),
                ("assert_text_contains", "search-results", "Nimbus", None),
            ),
            expected_final="The matching product appears.",
        ),
        TestDraft(
            key="TC-013",
            title="Emoji search does not crash the page",
            description="Unicode/emoji input must yield results or a clear empty state.",
            requirement_keys=["REQ-006"],
            feature="search",
            category="robustness",
            technique="error_guessing",
            priority="P1",
            risk_level="high",
            steps=_steps(
                ("goto", "search.html", None, None),
                ("enter_text", "search-input", "😀", None),
                ("tap", "search-submit", None, None),
                ("assert_text_contains", "search-results", "result", None),
            ),
            expected_final="Search resolves without a page error.",
        ),
    ]


def _all_tests() -> list[TestDraft]:
    return [*_login_tests(), *_cart_tests(), *_checkout_tests(), *_order_tests(), *_search_tests()]


def _build_test_design(payload: dict[str, Any]) -> dict[str, Any]:
    tests = _all_tests()
    return TestDesignOutput(
        tests=tests,
        assumptions=[
            "Element identifiers come from the crawled screen map (data-testid).",
            "The mock provider is demo-aware by design and is not a general NL test engine.",
        ],
    ).model_dump()


def _build_requirements(payload: dict[str, Any]) -> dict[str, Any]:
    drafts = [
        RequirementDraft(
            key=r["key"],
            title=r["title"],
            story=r.get("story", ""),
            acceptance_criteria=r.get("acceptance_criteria", []),
            type=r.get("type", "functional"),
            risk=r.get("risk", "medium"),
            assumptions=r.get("assumptions", []),
            ambiguity_flags=r.get("ambiguity_flags", []),
        )
        for r in payload.get("requirements", [])
    ]
    ambiguities = [flag for r in drafts for flag in r.ambiguity_flags]
    return RequirementsOutput(
        requirements=drafts,
        ambiguities=ambiguities,
        assumptions=["Ambiguous requirements are flagged for clarification, never invented."],
    ).model_dump()


def _build_edge_cases(payload: dict[str, Any]) -> dict[str, Any]:
    cases = [
        (
            "EC-001",
            "Whitespace-only email",
            "input",
            "REQ-001",
            0.7,
            "Trimmed input still bypasses validation.",
        ),
        (
            "EC-002",
            "Maximum-length email (254 chars)",
            "input",
            "REQ-001",
            0.5,
            "Storage or validation truncation.",
        ),
        (
            "EC-003",
            "Duplicate email registration",
            "input",
            "REQ-001",
            0.6,
            "Unique-account invariant.",
        ),
        (
            "EC-004",
            "Unicode and emoji in search",
            "input",
            "REQ-006",
            0.9,
            "Grapheme handling throws.",
        ),
        (
            "EC-005",
            "Rapid repeated login taps",
            "mobile",
            "REQ-001",
            0.65,
            "Duplicate session creation.",
        ),
        (
            "EC-006",
            "Screen rotation on checkout",
            "mobile",
            "REQ-004",
            0.55,
            "State loss on configuration change.",
        ),
        (
            "EC-007",
            "App backgrounded during checkout",
            "mobile",
            "REQ-003",
            0.6,
            "Cart state lost or stale.",
        ),
        (
            "EC-008",
            "Offline search then reconnect",
            "mobile",
            "REQ-006",
            0.7,
            "Recovery path never resolves.",
        ),
        (
            "EC-009",
            "Android back button after payment",
            "mobile",
            "REQ-003",
            0.6,
            "Re-entering a completed order.",
        ),
        (
            "EC-010",
            "Permission denied for storage",
            "mobile",
            "REQ-004",
            0.5,
            "Unhandled denial path.",
        ),
        (
            "EC-011",
            "Session expires mid-checkout",
            "integration",
            "REQ-001",
            0.75,
            "Silent failure on expired session.",
        ),
        (
            "EC-012",
            "Duplicate payment callback",
            "integration",
            "REQ-003",
            0.8,
            "Double charge risk.",
        ),
        (
            "EC-013",
            "Slow network during coupon apply",
            "integration",
            "REQ-004",
            0.6,
            "Double submit / stale UI.",
        ),
        ("EC-014", "Font scaling at 200%", "mobile", "REQ-002", 0.4, "Clipped validation text."),
        ("EC-015", "Locale change to RTL", "mobile", "REQ-005", 0.45, "Date rendering/layout."),
        (
            "EC-016",
            "Empty coupon submitted twice",
            "integration",
            "REQ-004",
            0.55,
            "Duplicate validation state.",
        ),
    ]
    edge_cases = [
        EdgeCaseDraft(
            key=key,
            title=title,
            category=category,
            risk="high" if score >= 0.7 else "medium" if score >= 0.5 else "low",
            risk_score=score,
            rationale=why,
            impact=why,
            probability="high" if score >= 0.7 else "medium",
            proposed_test=f"Exercise {title.lower()} and assert no unhandled error.",
            automation_feasible=category != "integration",
            requirement_keys=[req],
        )
        for key, title, category, req, score, why in cases
    ]
    return EdgeCasesOutput(
        edge_cases=edge_cases,
        assumptions=["Edge cases are risks to investigate, not confirmed defects."],
    ).model_dump()


def _build_risk(payload: dict[str, Any]) -> dict[str, Any]:
    tests = payload.get("tests", [])
    ranking = [
        RankedItem(
            ref=t["key"],
            kind="test",
            score={"critical": 1.0, "high": 0.75, "medium": 0.5, "low": 0.25}.get(
                t.get("risk_level", "medium"), 0.5
            ),
            rationale=f"{t.get('feature', 'feature')} risk for {t['key']}",
        )
        for t in tests
    ]
    ranking.sort(key=lambda item: -item.score)
    return RiskOutput(
        ranking=ranking,
        release_gate={
            "blocking_requirements": ["REQ-001", "REQ-003"],
            "policy": "critical defects block release",
        },
    ).model_dump()


def _build_automation(payload: dict[str, Any]) -> dict[str, Any]:
    test = payload.get("test", {})
    program = [StepDraft(**step) for step in test.get("steps", [])]
    lines = [
        "import pytest",
        "",
        "",
        "def test_generated():",
        "    # generated artifact: review before use",
    ]
    lines += [f"    # {s.action} {s.target or ''} {s.value or ''}".rstrip() for s in program]
    return AutomationOutput(
        program=program,
        pytest_snippet="\n".join(lines),
        assumptions=[
            "Generated code is an artifact; the server executes only the allowlisted DSL."
        ],
    ).model_dump()


_BUILDERS = {
    "RequirementsOutput": _build_requirements,
    "TestDesignOutput": _build_test_design,
    "EdgeCasesOutput": _build_edge_cases,
    "RiskOutput": _build_risk,
    "AutomationOutput": _build_automation,
}


class MockProvider:
    name = "mock"

    def __init__(self, model: str = "testpilot-mock-1") -> None:
        self.model = model

    def capabilities(self) -> Capabilities:
        return Capabilities(structured_outputs=True, max_context=32_000)

    def structured(
        self,
        schema: type[T],
        *,
        system: str,
        user: str,
        max_tokens: int | None = None,
    ) -> LLMResult:
        started = time.perf_counter()
        payload = json.loads(user) if user.strip() else {}
        builder = _BUILDERS.get(schema.__name__)
        if builder is None:
            raise ValueError(f"MockProvider has no builder for {schema.__name__}")
        data = builder(payload)
        validated = schema.model_validate(data)
        usage = Usage(prompt_tokens=max(1, len(user) // 4), completion_tokens=120)
        return LLMResult(
            data=validated.model_dump(),
            usage=usage,
            model=self.model,
            latency_ms=int((time.perf_counter() - started) * 1000),
        )
