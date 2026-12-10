from __future__ import annotations

from urllib.parse import urlparse

from .ai.base import ConfigurationError
from .ai.factory import DEFAULT_BASE_URLS
from .config import Settings

PROVIDER_HOSTS = {
    "openai": {"api.openai.com"},
    "nvidia": {"integrate.api.nvidia.com"},
    "openrouter": {"openrouter.ai"},
    "gemini": {"generativelanguage.googleapis.com"},
}


def _csv(value: str) -> set[str]:
    return {item.strip().lower() for item in value.split(",") if item.strip()}


def _parsed_url(url: str, *, label: str):
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError(f"{label} must be an absolute http(s) URL")
    if parsed.username or parsed.password:
        raise ValueError(f"{label} must not contain credentials")
    return parsed


def validate_target_url(url: str, settings: Settings) -> str:
    if not url:
        return url
    parsed = _parsed_url(url, label="target_url")
    host = parsed.hostname.lower()
    if host not in _csv(settings.target_allowlist):
        raise ValueError(
            f"target_url host '{host}' is not in the TESTPILOT_TARGET_ALLOWLIST"
        )
    return url


def validate_provider_url(kind: str, url: str | None, settings: Settings) -> str | None:
    kind = kind.lower()
    if kind == "mock":
        if url:
            raise ConfigurationError("mock provider must not configure a base URL")
        return None

    if kind == "openai_compatible":
        if not url:
            raise ConfigurationError(
                "openai_compatible requires a base URL configured in "
                "TESTPILOT_PROVIDER_ALLOWED_HOSTS"
            )
        allowed = _csv(settings.provider_allowed_hosts)
    elif kind == "ollama":
        url = url or DEFAULT_BASE_URLS[kind]
        allowed = {"localhost", "127.0.0.1", "::1"}
    elif kind in PROVIDER_HOSTS:
        url = url or DEFAULT_BASE_URLS[kind]
        allowed = PROVIDER_HOSTS[kind]
    else:
        raise ConfigurationError(f"Unknown provider '{kind}'")

    parsed = _parsed_url(url, label="provider base URL")
    host = parsed.hostname.lower()
    if host not in allowed:
        if kind == "ollama":
            raise ConfigurationError("ollama may only connect to a loopback host")
        raise ConfigurationError(
            f"provider base URL host '{host}' is not in the provider allowlist"
        )
    if parsed.scheme != "https" and kind != "ollama":
        raise ConfigurationError("external provider URLs must use HTTPS")
    return url
