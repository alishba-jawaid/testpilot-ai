from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class _Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class RequirementDraft(_Model):
    key: str
    title: str
    story: str = ""
    acceptance_criteria: list[str] = Field(default_factory=list)
    type: str = "functional"
    risk: str = "medium"
    assumptions: list[str] = Field(default_factory=list)
    ambiguity_flags: list[str] = Field(default_factory=list)


class RequirementsOutput(_Model):
    schema_version: str = "1"
    requirements: list[RequirementDraft] = Field(default_factory=list)
    ambiguities: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)


class StepDraft(_Model):
    action: str
    target: str | None = None
    value: str | None = None
    expected: str | None = None


class TestDraft(_Model):
    __test__ = False
    key: str
    title: str
    description: str = ""
    requirement_keys: list[str] = Field(default_factory=list)
    feature: str = ""
    category: str = "functional"
    technique: str = ""
    priority: str = "P2"
    risk_level: str = "medium"
    preconditions: list[str] = Field(default_factory=list)
    test_data: dict[str, Any] = Field(default_factory=dict)
    steps: list[StepDraft] = Field(default_factory=list)
    expected_final: str = ""
    automation_feasible: bool = True
    device_requirements: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)


class TestDesignOutput(_Model):
    __test__ = False
    schema_version: str = "1"
    tests: list[TestDraft] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)


class EdgeCaseDraft(_Model):
    key: str
    title: str
    category: str
    risk: str = "medium"
    risk_score: float = 0.5
    rationale: str = ""
    impact: str = ""
    probability: str = "medium"
    proposed_test: str = ""
    automation_feasible: bool = True
    requirement_keys: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)


class EdgeCasesOutput(_Model):
    schema_version: str = "1"
    edge_cases: list[EdgeCaseDraft] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)


class RankedItem(_Model):
    ref: str
    kind: str = "test"
    score: float
    rationale: str = ""


class RiskOutput(_Model):
    schema_version: str = "1"
    ranking: list[RankedItem] = Field(default_factory=list)
    release_gate: dict[str, Any] = Field(default_factory=dict)


class AutomationOutput(_Model):
    schema_version: str = "1"
    program: list[StepDraft] = Field(default_factory=list)
    pytest_snippet: str = ""
    assumptions: list[str] = Field(default_factory=list)
