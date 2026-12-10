from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .models import BenchmarkDefect, Project, Requirement

DEMO_SLUG = "demo-store"
REPO_ROOT = Path(__file__).resolve().parents[2]
GROUND_TRUTH_PATH = REPO_ROOT / "demo-app" / "ground-truth.json"

DEMO_REQUIREMENTS: list[dict] = [
    {
        "key": "REQ-001",
        "title": "Sign in with registered credentials",
        "story": (
            "As a registered user, I want to log in using my email and password so that "
            "I can access my account."
        ),
        "acceptance_criteria": [
            "Valid credentials land on the catalog screen.",
            "Invalid credentials show an error and do not log the user in.",
            "Unregistered accounts are rejected.",
            "Lockout policy after repeated failures is specified.",
            "Session persistence duration is specified.",
        ],
        "type": "functional",
        "risk": "critical",
        "ambiguity_flags": [
            "Account lockout policy after repeated failed attempts is unspecified",
            "Session persistence duration is unspecified",
        ],
    },
    {
        "key": "REQ-002",
        "title": "Password minimum length",
        "story": "As a security-conscious product owner, I want a minimum password length policy.",
        "acceptance_criteria": [
            "Passwords shorter than 8 characters are rejected with a clear message.",
            "Passwords of 8 characters or more are accepted.",
        ],
        "type": "functional",
        "risk": "high",
    },
    {
        "key": "REQ-003",
        "title": "Cart total includes shipping",
        "story": "As a shopper, I want to see the true amount I will be charged.",
        "acceptance_criteria": [
            "Cart total equals subtotal plus the flat 5.00 shipping fee.",
            "Subtotal and shipping are displayed separately.",
        ],
        "type": "functional",
        "risk": "critical",
    },
    {
        "key": "REQ-004",
        "title": "Coupon validation",
        "story": "As a shopper, I want feedback when I submit an invalid discount code.",
        "acceptance_criteria": [
            "Applying an empty coupon shows a validation error.",
            "A valid coupon confirms that it was applied.",
        ],
        "type": "functional",
        "risk": "medium",
        "ambiguity_flags": [
            "Coupon expiry and stacking rules are unspecified",
        ],
    },
    {
        "key": "REQ-005",
        "title": "Order history date format",
        "story": "As a support agent, I want order dates in a machine-readable ISO format.",
        "acceptance_criteria": ["Order dates render as YYYY-MM-DD."],
        "type": "non-functional",
        "risk": "low",
    },
    {
        "key": "REQ-006",
        "title": "Search handles unicode input",
        "story": "As a shopper, I want search to work with any characters, including emoji.",
        "acceptance_criteria": [
            "Submitting an emoji query returns a results list or a clear empty state.",
            "Search never throws a page error.",
        ],
        "type": "non-functional",
        "risk": "high",
        "ambiguity_flags": [
            "The supported Unicode ranges and fallback behaviour are unspecified",
        ],
    },
]


def load_ground_truth() -> list[dict]:
    if not GROUND_TRUTH_PATH.exists():
        return []
    return json.loads(GROUND_TRUTH_PATH.read_text())


def seed_demo(db: Session, *, base_url: str | None = None) -> Project:
    project = db.scalar(select(Project).where(Project.slug == DEMO_SLUG))
    if project is None:
        project = Project(
            slug=DEMO_SLUG,
            name="Northwind Store (Demo)",
            description=(
                "Benchmark storefront with five seeded defects. Playwright drives the real "
                "browser; the Android path uses the same step DSL with a simulated driver."
            ),
            platform="web",
            app_version="1.4.0",
            target_url=base_url or settings.runtime_demo_base_url(),
            config={
                "benchmark": True,
                "seeded_defects": 5,
                "dynamic_test_ids": [
                    "cart-empty",
                    "cart-subtotal",
                    "cart-shipping",
                    "cart-total",
                    "coupon-status",
                    "coupon-error",
                    "checkout-success",
                    "search-results",
                    "home",
                ],
            },
        )
        db.add(project)
        db.flush()

    existing = {
        key
        for (key,) in db.execute(
            select(Requirement.key).where(Requirement.project_id == project.id)
        )
    }
    for draft in DEMO_REQUIREMENTS:
        if draft["key"] in existing:
            continue
        db.add(
            Requirement(
                project_id=project.id,
                key=draft["key"],
                title=draft["title"],
                story=draft["story"],
                acceptance_criteria=draft["acceptance_criteria"],
                type=draft.get("type", "functional"),
                risk=draft.get("risk", "medium"),
                ambiguity_flags=draft.get("ambiguity_flags", []),
                assumptions=draft.get("assumptions", []),
            )
        )

    known = {
        key
        for (key,) in db.execute(
            select(BenchmarkDefect.key).where(BenchmarkDefect.project_id == project.id)
        )
    }
    for item in load_ground_truth():
        if item["key"] in known:
            continue
        db.add(
            BenchmarkDefect(
                project_id=project.id,
                key=item["key"],
                feature=item["feature"],
                severity=item["severity"],
                detection_signal=item["detection_signal"],
                description=item.get("description", ""),
            )
        )

    db.commit()
    db.refresh(project)
    return project
