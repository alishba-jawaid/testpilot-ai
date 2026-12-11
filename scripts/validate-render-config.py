#!/usr/bin/env python3
"""Validate the small, intentionally static Render Blueprint contract."""

from __future__ import annotations

import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BLUEPRINT = ROOT / "render.yaml"


def require(pattern: str, text: str, message: str) -> None:
    if not re.search(pattern, text, re.MULTILINE):
        raise AssertionError(message)


def main() -> None:
    if not BLUEPRINT.exists():
        raise AssertionError("render.yaml is missing")

    text = BLUEPRINT.read_text()
    require(r"^services:\s*$", text, "Blueprint must define services")
    if len(re.findall(r"^  - type:\s*web\s*$", text, re.MULTILINE)) != 1:
        raise AssertionError("Blueprint must define exactly one web service")
    require(r"^\s+runtime:\s*docker\s*$", text, "service must use Docker")
    require(r"^\s+plan:\s*free\s*$", text, "service must use the free plan")
    require(r"^\s+healthCheckPath:\s*/healthz\s*$", text, "health check must be /healthz")
    require(r"TESTPILOT_LLM_PROVIDER\s*$", text, "mock provider key is missing")
    require(r"^\s+value:\s*mock\s*$", text, "provider must be mock")
    require(r"TESTPILOT_SEED_DEMO\s*$", text, "demo seeding key is missing")
    require(r"^\s+value:\s*true\s*$", text, "demo seeding must be enabled")
    require(r"TESTPILOT_DATABASE_URL\s*$", text, "database key is missing")
    require(r"sqlite:////tmp/testpilot\.db", text, "database must be ephemeral")
    require(r"TESTPILOT_TARGET_ALLOWLIST\s*$", text, "target allowlist is missing")
    require(r"testpilot-ai-x1pp\.onrender\.com", text, "target host must be scoped")
    require(r"TESTPILOT_CORS_ORIGINS\s*$", text, "CORS origin key is missing")
    require(r"https://testpilot-ai-x1pp\.onrender\.com", text, "CORS must be same-origin")
    if re.search(r"API_KEY|SECRET|TOKEN", text, re.IGNORECASE):
        raise AssertionError("Blueprint must not contain secret-shaped values")

    print("render config contract passed")


if __name__ == "__main__":
    main()
