from __future__ import annotations

import json
import random
import time
from typing import Any, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from .base import Capabilities, ConfigurationError, LLMError, LLMResult, Usage

T = TypeVar("T", bound=BaseModel)


class OpenAICompatibleProvider:
    """Works with OpenAI, NVIDIA, OpenRouter, Gemini's OpenAI endpoint, and Ollama."""

    def __init__(
        self,
        *,
        name: str,
        base_url: str,
        api_key: str | None,
        model: str,
        timeout_s: float = 30.0,
        max_retries: int = 3,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        if not base_url:
            raise ConfigurationError(f"{name}: base_url is required")
        self.name = name
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.timeout_s = timeout_s
        self.max_retries = max_retries
        self._transport = transport

    def capabilities(self) -> Capabilities:
        return Capabilities(structured_outputs=True, max_context=128_000)

    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        return headers

    def structured(
        self,
        schema: type[T],
        *,
        system: str,
        user: str,
        max_tokens: int | None = None,
    ) -> LLMResult:
        body: dict[str, Any] = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "temperature": 0,
            "response_format": {
                "type": "json_schema",
                "json_schema": {
                    "name": schema.__name__,
                    "schema": schema.model_json_schema(),
                    "strict": False,
                },
            },
        }
        if max_tokens:
            body["max_tokens"] = max_tokens

        started = time.perf_counter()
        last_error: Exception | None = None
        with httpx.Client(timeout=self.timeout_s, transport=self._transport) as client:
            for attempt in range(self.max_retries + 1):
                try:
                    response = client.post(
                        f"{self.base_url}/chat/completions",
                        headers=self._headers(),
                        json=body,
                    )
                except httpx.HTTPError as exc:
                    last_error = exc
                else:
                    if response.status_code == 429 or response.status_code >= 500:
                        last_error = LLMError(
                            f"{self.name}: HTTP {response.status_code} from provider"
                        )
                    elif response.status_code >= 400:
                        raise ConfigurationError(
                            f"{self.name}: HTTP {response.status_code}: {response.text[:300]}"
                        )
                    else:
                        return self._parse(schema, response, started)
                if attempt < self.max_retries:
                    delay = min(8.0, 0.2 * (2**attempt)) * (0.5 + random.random())
                    time.sleep(delay)
        raise LLMError(f"{self.name}: provider unavailable after retries: {last_error}")

    def _parse(self, schema: type[T], response: httpx.Response, started: float) -> LLMResult:
        payload = response.json()
        try:
            content = payload["choices"][0]["message"]["content"]
            raw = json.loads(content)
            validated = schema.model_validate(raw)
        except (KeyError, IndexError, json.JSONDecodeError, ValidationError) as exc:
            raise LLMError(f"{self.name}: invalid structured response: {exc}") from exc
        usage = payload.get("usage") or {}
        return LLMResult(
            data=validated.model_dump(),
            usage=Usage(
                prompt_tokens=int(usage.get("prompt_tokens", 0)),
                completion_tokens=int(usage.get("completion_tokens", 0)),
            ),
            model=payload.get("model", self.model),
            latency_ms=int((time.perf_counter() - started) * 1000),
        )
