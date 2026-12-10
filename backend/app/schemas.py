from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class ProjectCreate(BaseModel):
    slug: str
    name: str
    description: str = ""
    platform: Literal["web", "android"] = "web"
    package_name: str | None = None
    app_version: str = "1.0.0"
    target_url: str = ""


class ProjectUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    target_url: str | None = None
    package_name: str | None = None
    app_version: str | None = None
    archived: bool | None = None


class TestUpdate(BaseModel):
    review_status: Literal["draft", "approved", "rejected"]


class DefectUpdate(BaseModel):
    adjudication: Literal["confirmed", "rejected", "duplicate"]


class Selection(BaseModel):
    mode: Literal["all_approved", "ids"] = "all_approved"
    ids: list[int] | None = None


class WorkflowCreate(BaseModel):
    project_id: int
    auto_approve: bool = False
    selection: Selection = Field(default_factory=Selection)


class Decision(BaseModel):
    test_id: int
    decision: Literal["approve", "reject"]


class ApproveBody(BaseModel):
    decisions: list[Decision] = Field(default_factory=list)


class ProviderSettings(BaseModel):
    name: str = "default"
    kind: str = "mock"
    model: str = "testpilot-mock-1"
    base_url: str | None = None
    temperature: float = 0.0
    budgets: dict[str, int] = Field(default_factory=dict)


def error_payload(code: str, message: str, request_id: str) -> dict[str, Any]:
    return {"error": {"code": code, "message": message, "request_id": request_id}}
