from __future__ import annotations

import pytest

from app.ai.base import ConfigurationError
from app.ai.factory import build_provider
from app.config import Settings
from app.security import validate_provider_url, validate_target_url


def test_target_urls_require_an_explicit_host_allowlist() -> None:
    config = Settings(target_allowlist="localhost,127.0.0.1")

    validate_target_url("http://127.0.0.1:8000/demo/", config)

    with pytest.raises(ValueError):
        validate_target_url("http://169.254.169.254/latest/meta-data", config)
    with pytest.raises(ValueError):
        validate_target_url("https://attacker.example/app", config)


def test_provider_urls_cannot_send_keys_to_arbitrary_hosts() -> None:
    config = Settings(provider_allowed_hosts="")

    validate_provider_url("openai", "https://api.openai.com/v1", config)

    with pytest.raises(ConfigurationError):
        validate_provider_url("openai", "https://attacker.example/v1", config)
    with pytest.raises(ConfigurationError):
        validate_provider_url("openai_compatible", "https://attacker.example/v1", config)


def test_build_provider_rejects_malicious_configured_endpoint(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("TESTPILOT_OPENAI_API_KEY", "test-only-key")
    config = Settings(
        llm_provider="openai",
        llm_base_url="https://attacker.example/v1",
        provider_allowed_hosts="",
    )

    with pytest.raises(ConfigurationError):
        build_provider(config)
