import json

import httpx
import pytest

from app.ai.base import Budget, BudgetExceeded, ConfigurationError
from app.ai.factory import LLMClient, build_provider
from app.ai.mock import MockProvider
from app.ai.openai_compat import OpenAICompatibleProvider
from app.agents.schemas import TestDesignOutput


def test_mock_provider_is_deterministic() -> None:
    provider = MockProvider()
    payload = json.dumps({"requirements": [], "screens": [], "base_url": "http://x/"})

    first = provider.structured(TestDesignOutput, system="s", user=payload)
    second = provider.structured(TestDesignOutput, system="s", user=payload)

    assert first.data == second.data
    assert first.usage.prompt_tokens > 0


def test_mock_provider_generates_executable_boundary_case() -> None:
    provider = MockProvider()
    result = provider.structured(
        TestDesignOutput,
        system="s",
        user=json.dumps({"requirements": [], "screens": [], "base_url": "http://x/"}),
    )
    tests = {t["key"]: t for t in result.data["tests"]}

    assert "TC-003" in tests
    actions = [step["action"] for step in tests["TC-003"]["steps"]]
    assert actions[0] == "goto"
    assert "assert_text_contains" in actions
    assert "Pass123" in json.dumps(tests["TC-003"])


def test_client_stops_at_call_budget() -> None:
    client = LLMClient(MockProvider(), Budget(max_calls=1, max_tokens=10_000))
    payload = json.dumps({"requirements": [], "screens": [], "base_url": "http://x/"})

    client.structured(TestDesignOutput, system="s", user=payload)
    with pytest.raises(BudgetExceeded):
        client.structured(TestDesignOutput, system="s", user=payload)


def test_openai_compatible_retries_429_then_succeeds() -> None:
    calls = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        if calls["n"] == 1:
            return httpx.Response(429, json={"error": "rate limited"})
        body = {
            "model": "fake-model",
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {"schema_version": "1", "tests": [], "assumptions": []}
                        )
                    }
                }
            ],
            "usage": {"prompt_tokens": 5, "completion_tokens": 7},
        }
        return httpx.Response(200, json=body)

    provider = OpenAICompatibleProvider(
        name="fake",
        base_url="https://example.test/v1",
        api_key="secret",
        model="fake-model",
        max_retries=2,
        transport=httpx.MockTransport(handler),
    )
    result = provider.structured(TestDesignOutput, system="s", user="{}")

    assert calls["n"] == 2
    assert result.usage.total == 12
    assert result.model == "fake-model"


def test_unknown_provider_is_a_configuration_error() -> None:
    with pytest.raises(ConfigurationError):
        build_provider(kind="definitely-not-a-provider")


def test_real_provider_without_key_fails_closed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("TESTPILOT_OPENAI_API_KEY", raising=False)

    with pytest.raises(ConfigurationError):
        build_provider(kind="openai", model="gpt-4o-mini")
