from __future__ import annotations

import os
from typing import Any, TypeVar

from pydantic import BaseModel

from ..config import Settings, settings
from .base import Budget, BudgetExceeded, ConfigurationError, LLMProvider, LLMResult
from .mock import MockProvider
from .openai_compat import OpenAICompatibleProvider

T = TypeVar("T", bound=BaseModel)

ENV_KEYS = {
    "openai": "TESTPILOT_OPENAI_API_KEY",
    "openai_compatible": "TESTPILOT_OPENAI_API_KEY",
    "nvidia": "TESTPILOT_NVIDIA_API_KEY",
    "openrouter": "TESTPILOT_OPENROUTER_API_KEY",
    "gemini": "TESTPILOT_GEMINI_API_KEY",
    "ollama": None,
}

DEFAULT_BASE_URLS = {
    "openai": "https://api.openai.com/v1",
    "nvidia": "https://integrate.api.nvidia.com/v1",
    "openrouter": "https://openrouter.ai/api/v1",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
    "ollama": "http://localhost:11434/v1",
}


def api_key_for(kind: str) -> str | None:
    env_name = ENV_KEYS.get(kind)
    if env_name is None:
        return None
    return os.environ.get(env_name)


def has_key(kind: str) -> bool:
    return bool(api_key_for(kind))


def build_provider(
    config: Settings | None = None,
    *,
    kind: str | None = None,
    model: str | None = None,
    base_url: str | None = None,
    provider_name: str | None = None,
) -> LLMProvider:
    config = config or settings
    kind = (kind or config.llm_provider).lower()
    model = model or config.llm_model

    if kind == "mock":
        return MockProvider(model=model or "testpilot-mock-1")

    if kind not in {*DEFAULT_BASE_URLS, "openai_compatible"}:
        raise ConfigurationError(
            f"Unknown provider '{kind}'. Expected one of: mock, {', '.join(DEFAULT_BASE_URLS)}"
        )

    from ..security import validate_provider_url

    configured_url = base_url or config.llm_base_url
    if kind == "openai_compatible" and not configured_url:
        raise ConfigurationError("openai_compatible requires a configured base URL")
    validated_url = validate_provider_url(kind, configured_url, config)
    key = api_key_for(kind)
    if kind != "ollama" and not key:
        raise ConfigurationError(
            f"{kind}: missing credentials. Set {ENV_KEYS[kind]} in the environment."
        )

    return OpenAICompatibleProvider(
        name=provider_name or kind,
        base_url=validated_url or DEFAULT_BASE_URLS[kind],
        api_key=key,
        model=model,
        timeout_s=config.llm_timeout_s,
        max_retries=config.llm_max_retries,
    )


class LLMClient:
    def __init__(self, provider: LLMProvider, budget: Budget) -> None:
        self.provider = provider
        self.budget = budget
        self.usage_total = 0

    def structured(
        self,
        schema: type[T],
        *,
        system: str,
        user: str,
        max_tokens: int | None = None,
    ) -> LLMResult:
        reason = self.budget.exhausted()
        if reason:
            raise BudgetExceeded(reason)
        result = self.provider.structured(schema, system=system, user=user, max_tokens=max_tokens)
        self.budget.spend(result.usage)
        self.usage_total += result.usage.total
        return result

    def snapshot(self) -> dict[str, Any]:
        return {**self.budget.snapshot(), "provider": self.provider.name}
