from __future__ import annotations

import enum
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utcnow() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class RunStatus(str, enum.Enum):
    __test__ = False
    QUEUED = "queued"
    RUNNING = "running"
    PAUSED = "paused"
    AWAITING_APPROVAL = "awaiting_approval"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class TestStatus(str, enum.Enum):
    __test__ = False
    PASSED = "passed"
    FAILED = "failed"
    BLOCKED = "blocked"
    SKIPPED = "skipped"
    ERROR = "error"
    NOT_RUN = "not_run"
    PASSED_AFTER_RETRY = "passed_after_retry"

    @classmethod
    def terminal(cls) -> frozenset[str]:
        return frozenset(
            {
                cls.PASSED.value,
                cls.FAILED.value,
                cls.BLOCKED.value,
                cls.SKIPPED.value,
                cls.ERROR.value,
                cls.PASSED_AFTER_RETRY.value,
            }
        )


class ReviewStatus(str, enum.Enum):
    DRAFT = "draft"
    APPROVED = "approved"
    REJECTED = "rejected"


class FailureCategory(str, enum.Enum):
    SUSPECTED_APP_DEFECT = "suspected_app_defect"
    CONFIRMED_REQUIREMENT_VIOLATION = "confirmed_requirement_violation"
    AUTOMATION_DEFECT = "automation_defect"
    LOCATOR_ISSUE = "locator_issue"
    ENVIRONMENT_FAILURE = "environment_failure"
    TEST_DATA_ISSUE = "test_data_issue"
    NETWORK_ISSUE = "network_issue"
    POTENTIAL_FLAKY_TEST = "potential_flaky_test"
    REQUIREMENT_AMBIGUITY = "requirement_ambiguity"
    UNKNOWN = "unknown"


class Severity(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class Adjudication(str, enum.Enum):
    PENDING = "pending"
    CONFIRMED = "confirmed"
    REJECTED = "rejected"
    DUPLICATE = "duplicate"


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    platform: Mapped[str] = mapped_column(String(20), default="web")  # web | android
    package_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    app_version: Mapped[str] = mapped_column(String(50), default="1.0.0")
    target_url: Mapped[str] = mapped_column(String(500), default="")
    config: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    archived: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    requirements: Mapped[list[Requirement]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    screens: Mapped[list[Screen]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    test_cases: Mapped[list[TestCase]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    edge_cases: Mapped[list[EdgeCase]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    defects: Mapped[list[Defect]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )


class Requirement(Base):
    __tablename__ = "requirements"
    __table_args__ = (UniqueConstraint("project_id", "key", name="uq_requirement_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    key: Mapped[str] = mapped_column(String(32))
    title: Mapped[str] = mapped_column(String(300))
    story: Mapped[str] = mapped_column(Text, default="")
    acceptance_criteria: Mapped[list[str]] = mapped_column(JSON, default=list)
    type: Mapped[str] = mapped_column(String(30), default="functional")
    risk: Mapped[str] = mapped_column(String(20), default="medium")
    status: Mapped[str] = mapped_column(String(20), default="active")
    ambiguity_flags: Mapped[list[str]] = mapped_column(JSON, default=list)
    assumptions: Mapped[list[str]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    project: Mapped[Project] = relationship(back_populates="requirements")


class Screen(Base):
    __tablename__ = "screens"
    __table_args__ = (UniqueConstraint("project_id", "signature", name="uq_screen_signature"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    path: Mapped[str] = mapped_column(String(500))
    title: Mapped[str] = mapped_column(String(300), default="")
    signature: Mapped[str] = mapped_column(String(64))
    activity: Mapped[str] = mapped_column(String(200), default="")
    hierarchy: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    elements: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    screenshot_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    transitions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    visit_count: Mapped[int] = mapped_column(Integer, default=1)
    depth: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    project: Mapped[Project] = relationship(back_populates="screens")


class TestCase(Base):
    __test__ = False
    __tablename__ = "test_cases"
    __table_args__ = (UniqueConstraint("project_id", "key", name="uq_test_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    key: Mapped[str] = mapped_column(String(32))
    title: Mapped[str] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text, default="")
    requirement_keys: Mapped[list[str]] = mapped_column(JSON, default=list)
    feature: Mapped[str] = mapped_column(String(120), default="")
    category: Mapped[str] = mapped_column(String(50), default="functional")
    technique: Mapped[str] = mapped_column(String(60), default="")
    priority: Mapped[str] = mapped_column(String(4), default="P2")
    risk_level: Mapped[str] = mapped_column(String(20), default="medium")
    preconditions: Mapped[list[str]] = mapped_column(JSON, default=list)
    test_data: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    steps: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    expected_final: Mapped[str] = mapped_column(Text, default="")
    automation_feasible: Mapped[bool] = mapped_column(Boolean, default=True)
    device_requirements: Mapped[list[str]] = mapped_column(JSON, default=list)
    assumptions: Mapped[list[str]] = mapped_column(JSON, default=list)
    evidence_requirements: Mapped[list[str]] = mapped_column(JSON, default=list)
    review_status: Mapped[str] = mapped_column(String(20), default=ReviewStatus.DRAFT.value)
    automation: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    project: Mapped[Project] = relationship(back_populates="test_cases")


class EdgeCase(Base):
    __tablename__ = "edge_cases"
    __table_args__ = (UniqueConstraint("project_id", "key", name="uq_edge_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    key: Mapped[str] = mapped_column(String(32))
    title: Mapped[str] = mapped_column(String(300))
    category: Mapped[str] = mapped_column(String(60), default="")
    risk: Mapped[str] = mapped_column(String(20), default="medium")
    risk_score: Mapped[float] = mapped_column(Float, default=0.5)
    rationale: Mapped[str] = mapped_column(Text, default="")
    impact: Mapped[str] = mapped_column(Text, default="")
    probability: Mapped[str] = mapped_column(String(20), default="medium")
    proposed_test: Mapped[str] = mapped_column(Text, default="")
    automation_feasible: Mapped[bool] = mapped_column(Boolean, default=True)
    requirement_keys: Mapped[list[str]] = mapped_column(JSON, default=list)
    assumptions: Mapped[list[str]] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(20), default="identified")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    project: Mapped[Project] = relationship(back_populates="edge_cases")


class WorkflowRun(Base):
    __tablename__ = "workflow_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    status: Mapped[str] = mapped_column(String(24), default=RunStatus.QUEUED.value)
    current_node: Mapped[str | None] = mapped_column(String(60), nullable=True)
    state: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    budget: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    selection: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    auto_approve: Mapped[bool] = mapped_column(Boolean, default=False)
    actor: Mapped[str] = mapped_column(String(80), default="api")
    paused_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    tokens_used: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    node_runs: Mapped[list[NodeRun]] = relationship(
        back_populates="workflow", cascade="all, delete-orphan"
    )


class NodeRun(Base):
    __tablename__ = "node_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workflow_id: Mapped[int] = mapped_column(
        ForeignKey("workflow_runs.id", ondelete="CASCADE"), index=True
    )
    node: Mapped[str] = mapped_column(String(60))
    attempt: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(20), default="running")
    output: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    tokens: Mapped[int] = mapped_column(Integer, default=0)
    duration_ms: Mapped[int] = mapped_column(Integer, default=0)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    workflow: Mapped[WorkflowRun] = relationship(back_populates="node_runs")


class ExecutionRun(Base):
    __tablename__ = "execution_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    workflow_id: Mapped[int | None] = mapped_column(
        ForeignKey("workflow_runs.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(24), default="running")
    device: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    app_version: Mapped[str] = mapped_column(String(50), default="")
    selection: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    scheduled: Mapped[int] = mapped_column(Integer, default=0)
    summary: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    results: Mapped[list[TestResult]] = relationship(
        back_populates="execution", cascade="all, delete-orphan"
    )


class TestResult(Base):
    __test__ = False
    __tablename__ = "test_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    execution_id: Mapped[int] = mapped_column(
        ForeignKey("execution_runs.id", ondelete="CASCADE"), index=True
    )
    test_case_id: Mapped[int] = mapped_column(ForeignKey("test_cases.id"), index=True)
    attempt: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(24), default=TestStatus.NOT_RUN.value)
    duration_ms: Mapped[int] = mapped_column(Integer, default=0)
    first_attempt: Mapped[bool] = mapped_column(Boolean, default=True)
    failure_category: Mapped[str | None] = mapped_column(String(40), nullable=True)
    failure_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    console_errors: Mapped[list[str]] = mapped_column(JSON, default=list)
    evidence: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    execution: Mapped[ExecutionRun] = relationship(back_populates="results")
    steps: Mapped[list[StepResult]] = relationship(
        back_populates="result", cascade="all, delete-orphan"
    )


class StepResult(Base):
    __tablename__ = "step_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    test_result_id: Mapped[int] = mapped_column(
        ForeignKey("test_results.id", ondelete="CASCADE"), index=True
    )
    index: Mapped[int] = mapped_column(Integer)
    action: Mapped[str] = mapped_column(String(50))
    status: Mapped[str] = mapped_column(String(20), default="passed")
    expected: Mapped[str | None] = mapped_column(Text, nullable=True)
    actual: Mapped[str | None] = mapped_column(Text, nullable=True)
    screenshot_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    log: Mapped[str | None] = mapped_column(Text, nullable=True)

    result: Mapped[TestResult] = relationship(back_populates="steps")


class Defect(Base):
    __tablename__ = "defects"
    __table_args__ = (UniqueConstraint("project_id", "key", name="uq_defect_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    key: Mapped[str] = mapped_column(String(32))
    summary: Mapped[str] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text, default="")
    feature: Mapped[str] = mapped_column(String(120), default="")
    severity: Mapped[str] = mapped_column(String(20), default=Severity.MEDIUM.value)
    priority: Mapped[str] = mapped_column(String(4), default="P2")
    status: Mapped[str] = mapped_column(String(20), default="open")
    adjudication: Mapped[str] = mapped_column(String(20), default=Adjudication.PENDING.value)
    environment: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    steps: Mapped[list[str]] = mapped_column(JSON, default=list)
    expected: Mapped[str] = mapped_column(Text, default="")
    actual: Mapped[str] = mapped_column(Text, default="")
    reproducibility: Mapped[str] = mapped_column(String(40), default="always")
    evidence: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    test_case_id: Mapped[int | None] = mapped_column(
        ForeignKey("test_cases.id", ondelete="SET NULL"), nullable=True
    )
    requirement_keys: Mapped[list[str]] = mapped_column(JSON, default=list)
    root_cause: Mapped[str] = mapped_column(Text, default="")
    confidence: Mapped[str] = mapped_column(String(20), default="medium")
    next_action: Mapped[str] = mapped_column(Text, default="")
    duplicate_of: Mapped[int | None] = mapped_column(Integer, nullable=True)
    signature: Mapped[str] = mapped_column(String(64), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    project: Mapped[Project] = relationship(back_populates="defects")


class MetricSnapshot(Base):
    __tablename__ = "metric_snapshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    execution_id: Mapped[int | None] = mapped_column(
        ForeignKey("execution_runs.id", ondelete="SET NULL"), nullable=True
    )
    metrics: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    computed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ProviderConfig(Base):
    __tablename__ = "provider_configs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    kind: Mapped[str] = mapped_column(String(40), default="openai_compatible")
    base_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    model: Mapped[str] = mapped_column(String(120), default="")
    temperature: Mapped[float] = mapped_column(Float, default=0.0)
    max_tokens: Mapped[int] = mapped_column(Integer, default=4096)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    budget: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class BenchmarkDefect(Base):
    __tablename__ = "benchmark_defects"
    __table_args__ = (UniqueConstraint("project_id", "key", name="uq_benchmark_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    key: Mapped[str] = mapped_column(String(32))
    feature: Mapped[str] = mapped_column(String(120), default="")
    severity: Mapped[str] = mapped_column(String(20), default=Severity.MEDIUM.value)
    detection_signal: Mapped[str] = mapped_column(Text, default="")
    description: Mapped[str] = mapped_column(Text, default="")
