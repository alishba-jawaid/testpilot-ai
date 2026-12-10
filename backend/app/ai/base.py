from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Protocol, TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class LLMError(RuntimeError):
    pass


class ConfigurationError(LLMError):
    pass


class BudgetExceeded(LLMError):
    pass


@dataclass(frozen=True)
class Usage:
    prompt_tokens: int = 0
    completion_tokens: int = 0

    @property
    def total(self) -> int:
        return self.prompt_tokens + self.completion_tokens


@dataclass(frozen=True)
class Capabilities:
    structured_outputs: bool = True
    max_context: int = 128_000


@dataclass
class LLMResult:
    data: dict[str, Any]
    usage: Usage
    model: str
    latency_ms: int


class LLMProvider(Protocol):
    name: str

    def capabilities(self) -> Capabilities: ...

    def structured(
        self,
        schema: type[T],
        *,
        system: str,
        user: str,
        max_tokens: int | None = None,
    ) -> LLMResult: ...


@dataclass
class Budget:
    max_calls: int = 80
    max_tokens: int = 150_000
    calls: int = 0
    tokens: int = 0
    fields_used: dict[str, Any] = field(default_factory=dict)

    def spend(self, usage: Usage) -> None:
        self.calls += 1
        self.tokens += usage.total

    def exhausted(self) -> str | None:
        if self.calls >= self.max_calls:
            return f"llm call budget reached ({self.max_calls})"
        if self.tokens >= self.max_tokens:
            return f"token budget reached ({self.max_tokens})"
        return None

    def snapshot(self) -> dict[str, int]:
        return {
            "calls": self.calls,
            "tokens": self.tokens,
            "max_calls": self.max_calls,
            "max_tokens": self.max_tokens,
        }
