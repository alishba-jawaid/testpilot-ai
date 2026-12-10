from __future__ import annotations

import json
import threading
import time
from collections.abc import Iterator
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse, StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import db
from ..ai.base import ConfigurationError
from ..ai.factory import has_key
from ..config import settings
from ..execution.dsl import pytest_snippet
from ..metrics.engine import compute_metrics
from ..models import (
    Defect,
    EdgeCase,
    ExecutionRun,
    NodeRun,
    Project,
    ProviderConfig,
    Requirement,
    Screen,
    StepResult,
    TestCase,
    TestResult,
    WorkflowRun,
    utcnow,
)
from ..schemas import (
    ApproveBody,
    DefectUpdate,
    ProjectCreate,
    ProjectUpdate,
    ProviderSettings,
    TestUpdate,
    WorkflowCreate,
)
from ..security import validate_provider_url, validate_target_url
from ..seed import seed_demo
from ..workflow.engine import advance, approve, cancel, pause, resume, start_run

router = APIRouter(prefix="/api/v1")


def get_session() -> Iterator[Session]:
    session = db.SessionLocal()
    try:
        yield session
    finally:
        session.close()


def _not_found(what: str, ident: Any) -> HTTPException:
    return HTTPException(status_code=404, detail=f"{what} {ident} not found")


# ---------------------------------------------------------------- serialisers


def project_out(session: Session, project: Project) -> dict[str, Any]:
    counts = {
        "requirements": session.scalar(
            select(func.count())
            .select_from(Requirement)
            .where(Requirement.project_id == project.id)
        )
        or 0,
        "tests": session.scalar(
            select(func.count()).select_from(TestCase).where(TestCase.project_id == project.id)
        )
        or 0,
        "defects": session.scalar(
            select(func.count())
            .select_from(Defect)
            .where(Defect.project_id == project.id, Defect.status == "open")
        )
        or 0,
    }
    return {
        "id": project.id,
        "slug": project.slug,
        "name": project.name,
        "description": project.description,
        "platform": project.platform,
        "package_name": project.package_name,
        "app_version": project.app_version,
        "target_url": project.target_url,
        "archived": project.archived,
        "counts": counts,
        "created_at": project.created_at.isoformat(),
    }


def requirement_out(row: Requirement, linked: int) -> dict[str, Any]:
    return {
        "id": row.id,
        "key": row.key,
        "title": row.title,
        "story": row.story,
        "acceptance_criteria": row.acceptance_criteria,
        "type": row.type,
        "risk": row.risk,
        "status": row.status,
        "ambiguity_flags": row.ambiguity_flags,
        "assumptions": row.assumptions,
        "linked_test_count": linked,
    }


def screen_out(row: Screen) -> dict[str, Any]:
    return {
        "id": row.id,
        "path": row.path,
        "title": row.title,
        "activity": row.activity,
        "elements": row.elements,
        "screenshot_path": row.screenshot_path,
        "transitions": row.transitions,
        "visit_count": row.visit_count,
        "depth": row.depth,
    }


def test_out(row: TestCase, last_status: str | None = None) -> dict[str, Any]:
    return {
        "id": row.id,
        "key": row.key,
        "title": row.title,
        "description": row.description,
        "requirement_keys": row.requirement_keys,
        "feature": row.feature,
        "category": row.category,
        "technique": row.technique,
        "priority": row.priority,
        "risk_level": row.risk_level,
        "preconditions": row.preconditions,
        "test_data": row.test_data,
        "steps": row.steps,
        "expected_final": row.expected_final,
        "automation_feasible": row.automation_feasible,
        "assumptions": row.assumptions,
        "review_status": row.review_status,
        "automation": row.automation,
        "last_status": last_status,
    }


def edge_case_out(row: EdgeCase) -> dict[str, Any]:
    return {
        "id": row.id,
        "key": row.key,
        "title": row.title,
        "category": row.category,
        "risk": row.risk,
        "risk_score": row.risk_score,
        "rationale": row.rationale,
        "impact": row.impact,
        "probability": row.probability,
        "proposed_test": row.proposed_test,
        "automation_feasible": row.automation_feasible,
        "requirement_keys": row.requirement_keys,
        "status": row.status,
    }


def _step_out(step: StepResult) -> dict[str, Any]:
    return {
        "index": step.index,
        "action": step.action,
        "status": step.status,
        "expected": step.expected,
        "actual": step.actual,
        "screenshot_path": step.screenshot_path,
        "log": step.log,
    }


def result_out(session: Session, row: TestResult) -> dict[str, Any]:
    test = session.get(TestCase, row.test_case_id)
    steps = list(
        session.scalars(
            select(StepResult).where(StepResult.test_result_id == row.id).order_by(StepResult.index)
        )
    )
    return {
        "id": row.id,
        "test_case_id": row.test_case_id,
        "test_key": test.key if test else f"#{row.test_case_id}",
        "title": test.title if test else "",
        "attempt": row.attempt,
        "status": row.status,
        "duration_ms": row.duration_ms,
        "first_attempt": row.first_attempt,
        "failure_category": row.failure_category,
        "failure_summary": row.failure_summary,
        "evidence": row.evidence or {},
        "console_errors": row.console_errors or [],
        "steps": [_step_out(step) for step in steps],
    }


def run_out(session: Session, row: ExecutionRun) -> dict[str, Any]:
    results = list(
        session.scalars(
            select(TestResult)
            .where(TestResult.execution_id == row.id)
            .order_by(TestResult.test_case_id, TestResult.attempt)
        )
    )
    return {
        "id": row.id,
        "project_id": row.project_id,
        "workflow_id": row.workflow_id,
        "status": row.status,
        "device": row.device,
        "app_version": row.app_version,
        "scheduled": row.scheduled,
        "summary": row.summary,
        "started_at": row.started_at.isoformat(),
        "finished_at": row.finished_at.isoformat() if row.finished_at else None,
        "results": [result_out(session, result) for result in results],
    }


def defect_out(row: Defect) -> dict[str, Any]:
    return {
        "id": row.id,
        "key": row.key,
        "summary": row.summary,
        "description": row.description,
        "feature": row.feature,
        "severity": row.severity,
        "priority": row.priority,
        "status": row.status,
        "adjudication": row.adjudication,
        "steps": row.steps,
        "expected": row.expected,
        "actual": row.actual,
        "root_cause": row.root_cause,
        "confidence": row.confidence,
        "next_action": row.next_action,
        "evidence": (row.evidence or [{}])[0] if row.evidence else {},
        "test_case_id": row.test_case_id,
        "requirement_keys": row.requirement_keys,
        "duplicate_of": row.duplicate_of,
        "created_at": row.created_at.isoformat(),
    }


def workflow_out(session: Session, row: WorkflowRun) -> dict[str, Any]:
    nodes = list(
        session.scalars(select(NodeRun).where(NodeRun.workflow_id == row.id).order_by(NodeRun.id))
    )
    return {
        "id": row.id,
        "project_id": row.project_id,
        "status": row.status,
        "current_node": row.current_node,
        "paused_reason": row.paused_reason,
        "auto_approve": row.auto_approve,
        "tokens_used": row.tokens_used,
        "error": row.error,
        "created_at": row.created_at.isoformat(),
        "started_at": row.started_at.isoformat() if row.started_at else None,
        "finished_at": row.finished_at.isoformat() if row.finished_at else None,
        "node_runs": [
            {
                "node": node.node,
                "status": node.status,
                "duration_ms": node.duration_ms,
                "tokens": node.tokens,
                "error": node.error,
            }
            for node in nodes
        ],
        "pending_approval": (row.state or {}).get("pending_approval"),
    }


# --------------------------------------------------------------------- routes


@router.get("/projects")
def list_projects(session: Session = Depends(get_session)) -> list[dict[str, Any]]:
    rows = session.scalars(select(Project).order_by(Project.id))
    return [project_out(session, row) for row in rows]


@router.post("/projects", status_code=201)
def create_project(body: ProjectCreate, session: Session = Depends(get_session)) -> dict[str, Any]:
    if session.scalar(select(Project).where(Project.slug == body.slug)):
        raise HTTPException(status_code=409, detail=f"project slug '{body.slug}' already exists")
    try:
        validate_target_url(body.target_url, settings)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    project = Project(**body.model_dump())
    session.add(project)
    session.commit()
    session.refresh(project)
    return project_out(session, project)


@router.get("/projects/{project_id}")
def get_project(project_id: int, session: Session = Depends(get_session)) -> dict[str, Any]:
    project = session.get(Project, project_id)
    if project is None:
        raise _not_found("project", project_id)
    return project_out(session, project)


@router.patch("/projects/{project_id}")
def update_project(
    project_id: int, body: ProjectUpdate, session: Session = Depends(get_session)
) -> dict[str, Any]:
    project = session.get(Project, project_id)
    if project is None:
        raise _not_found("project", project_id)
    if body.target_url is not None:
        try:
            validate_target_url(body.target_url, settings)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(project, key, value)
    session.commit()
    return project_out(session, project)


@router.get("/projects/{project_id}/requirements")
def list_requirements(
    project_id: int, session: Session = Depends(get_session)
) -> list[dict[str, Any]]:
    rows = list(session.scalars(select(Requirement).where(Requirement.project_id == project_id)))
    tests = list(session.scalars(select(TestCase).where(TestCase.project_id == project_id)))
    linked: dict[str, int] = {}
    for test in tests:
        for key in test.requirement_keys or []:
            linked[key] = linked.get(key, 0) + 1
    return [requirement_out(row, linked.get(row.key, 0)) for row in rows]


@router.get("/projects/{project_id}/screens")
def list_screens(project_id: int, session: Session = Depends(get_session)) -> list[dict[str, Any]]:
    rows = session.scalars(select(Screen).where(Screen.project_id == project_id))
    return [screen_out(row) for row in rows]


@router.get("/projects/{project_id}/tests")
def list_tests(
    project_id: int,
    review_status: str | None = None,
    risk_level: str | None = None,
    q: str | None = None,
    session: Session = Depends(get_session),
) -> list[dict[str, Any]]:
    query = select(TestCase).where(TestCase.project_id == project_id)
    if review_status:
        query = query.where(TestCase.review_status == review_status)
    if risk_level:
        query = query.where(TestCase.risk_level == risk_level)
    if q:
        query = query.where(TestCase.title.ilike(f"%{q}%"))
    rows = list(session.scalars(query.order_by(TestCase.key)))
    latest = _latest_statuses(session, project_id)
    return [test_out(row, latest.get(row.id)) for row in rows]


def _latest_statuses(session: Session, project_id: int) -> dict[int, str]:
    rows = list(
        session.scalars(
            select(TestResult)
            .join(ExecutionRun, ExecutionRun.id == TestResult.execution_id)
            .where(ExecutionRun.project_id == project_id)
            .order_by(TestResult.id)
        )
    )
    latest: dict[int, str] = {}
    for row in rows:
        latest[row.test_case_id] = row.status
    return latest


@router.patch("/tests/{test_id}")
def update_test(
    test_id: int, body: TestUpdate, session: Session = Depends(get_session)
) -> dict[str, Any]:
    test = session.get(TestCase, test_id)
    if test is None:
        raise _not_found("test", test_id)
    test.review_status = body.review_status
    session.commit()
    return test_out(test)


@router.get("/tests/{test_id}/code", response_class=PlainTextResponse)
def test_code(test_id: int, session: Session = Depends(get_session)) -> PlainTextResponse:
    test = session.get(TestCase, test_id)
    if test is None:
        raise _not_found("test", test_id)
    program = test.automation or test.steps or []
    header = (
        f"# {test.key}: {test.title}\n"
        "# Generated artifact. The server executes only the allowlisted DSL.\n\n"
    )
    return PlainTextResponse(header + pytest_snippet(program))


@router.get("/projects/{project_id}/edge-cases")
def list_edge_cases(
    project_id: int, session: Session = Depends(get_session)
) -> list[dict[str, Any]]:
    rows = session.scalars(
        select(EdgeCase)
        .where(EdgeCase.project_id == project_id)
        .order_by(EdgeCase.risk_score.desc())
    )
    return [edge_case_out(row) for row in rows]


@router.get("/projects/{project_id}/metrics/overview")
def metrics_overview(project_id: int, session: Session = Depends(get_session)) -> dict[str, Any]:
    if session.get(Project, project_id) is None:
        raise _not_found("project", project_id)
    return compute_metrics(session, project_id)


@router.get("/projects/{project_id}/defects")
def list_defects(project_id: int, session: Session = Depends(get_session)) -> list[dict[str, Any]]:
    rows = session.scalars(
        select(Defect).where(Defect.project_id == project_id).order_by(Defect.id)
    )
    return [defect_out(row) for row in rows]


@router.patch("/defects/{defect_id}")
def update_defect(
    defect_id: int, body: DefectUpdate, session: Session = Depends(get_session)
) -> dict[str, Any]:
    defect = session.get(Defect, defect_id)
    if defect is None:
        raise _not_found("defect", defect_id)
    defect.adjudication = body.adjudication
    if body.adjudication == "rejected":
        defect.status = "closed"
    if body.adjudication == "duplicate":
        defect.status = "duplicate"
    session.commit()
    return defect_out(defect)


@router.post("/workflows", status_code=202)
def create_workflow(
    body: WorkflowCreate, session: Session = Depends(get_session)
) -> dict[str, Any]:
    project = session.get(Project, body.project_id)
    if project is None:
        raise _not_found("project", body.project_id)
    try:
        run = start_run(
            session,
            project,
            auto_approve=body.auto_approve,
            selection=body.selection.model_dump(),
            actor="dashboard",
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    thread = threading.Thread(target=_run_workflow, args=(run.id,), daemon=True)
    thread.start()
    return {"id": run.id, "status": run.status}


def _run_workflow(run_id: int) -> None:
    session = db.SessionLocal()
    try:
        advance(session, run_id)
    except Exception as exc:  # noqa: BLE001 - background thread must record failures
        run = session.get(WorkflowRun, run_id)
        if run is not None:
            run.status = "failed"
            run.error = f"background: {type(exc).__name__}: {exc}"
            run.finished_at = utcnow()
            session.commit()
    finally:
        session.close()


@router.get("/workflows/{workflow_id}")
def get_workflow(workflow_id: int, session: Session = Depends(get_session)) -> dict[str, Any]:
    run = session.get(WorkflowRun, workflow_id)
    if run is None:
        raise _not_found("workflow", workflow_id)
    return workflow_out(session, run)


@router.get("/workflows/{workflow_id}/events")
def workflow_events(workflow_id: int) -> StreamingResponse:
    def stream() -> Iterator[str]:
        session = db.SessionLocal()
        try:
            terminal = {"completed", "failed", "cancelled"}
            for _ in range(600):
                run = session.get(WorkflowRun, workflow_id)
                session.refresh(run) if run is not None else None
                if run is None:
                    yield 'event: error\ndata: {"error": "not found"}\n\n'
                    return
                payload = json.dumps(workflow_out(session, run))
                yield f"event: status\ndata: {payload}\n\n"
                if run.status in terminal:
                    return
                time.sleep(0.5)
        finally:
            session.close()

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/workflows/{workflow_id}/approve")
def approve_workflow(
    workflow_id: int, body: ApproveBody, session: Session = Depends(get_session)
) -> dict[str, Any]:
    try:
        run = approve(
            session,
            workflow_id,
            [decision.model_dump() for decision in body.decisions],
            actor="dashboard",
        )
    except LookupError as exc:
        raise _not_found("workflow", workflow_id) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return workflow_out(session, run)


@router.post("/workflows/{workflow_id}/pause")
def pause_workflow(workflow_id: int, session: Session = Depends(get_session)) -> dict[str, Any]:
    try:
        run = pause(session, workflow_id)
    except LookupError as exc:
        raise _not_found("workflow", workflow_id) from exc
    return workflow_out(session, run)


@router.post("/workflows/{workflow_id}/resume")
def resume_workflow(workflow_id: int, session: Session = Depends(get_session)) -> dict[str, Any]:
    try:
        run = resume(session, workflow_id)
    except LookupError as exc:
        raise _not_found("workflow", workflow_id) from exc
    return workflow_out(session, run)


@router.post("/workflows/{workflow_id}/cancel")
def cancel_workflow(workflow_id: int, session: Session = Depends(get_session)) -> dict[str, Any]:
    try:
        run = cancel(session, workflow_id)
    except LookupError as exc:
        raise _not_found("workflow", workflow_id) from exc
    return workflow_out(session, run)


@router.get("/projects/{project_id}/runs")
def list_runs(project_id: int, session: Session = Depends(get_session)) -> list[dict[str, Any]]:
    rows = session.scalars(
        select(ExecutionRun)
        .where(ExecutionRun.project_id == project_id)
        .order_by(ExecutionRun.id.desc())
    )
    return [run_out(session, row) for row in rows]


@router.get("/runs/{run_id}")
def get_run(run_id: int, session: Session = Depends(get_session)) -> dict[str, Any]:
    row = session.get(ExecutionRun, run_id)
    if row is None:
        raise _not_found("run", run_id)
    return run_out(session, row)


def _provider_row(session: Session) -> ProviderConfig:
    row = session.scalar(select(ProviderConfig).where(ProviderConfig.name == "default"))
    if row is None:
        row = ProviderConfig(
            name="default",
            kind=settings.llm_provider,
            model=settings.llm_model,
            base_url=settings.llm_base_url,
            budget={
                "max_llm_calls": settings.max_llm_calls,
                "max_tokens": settings.max_tokens,
                "max_exploration_steps": settings.max_exploration_steps,
            },
        )
        session.add(row)
        session.commit()
        session.refresh(row)
    return row


def _provider_out(row: ProviderConfig) -> dict[str, Any]:
    return {
        "name": row.name,
        "kind": row.kind,
        "model": row.model,
        "base_url": row.base_url,
        "temperature": row.temperature,
        "has_key": has_key(row.kind),
        "budgets": row.budget or {},
    }


@router.get("/settings/provider")
def get_provider_settings(session: Session = Depends(get_session)) -> dict[str, Any]:
    return _provider_out(_provider_row(session))


@router.put("/settings/provider")
def put_provider_settings(
    body: ProviderSettings, session: Session = Depends(get_session)
) -> dict[str, Any]:
    try:
        validated_url = validate_provider_url(body.kind, body.base_url, settings)
    except (ConfigurationError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    row = _provider_row(session)
    row.kind = body.kind
    row.model = body.model
    row.base_url = validated_url
    row.temperature = body.temperature
    row.budget = {
        "max_llm_calls": int(body.budgets.get("max_llm_calls", settings.max_llm_calls)),
        "max_tokens": int(body.budgets.get("max_tokens", settings.max_tokens)),
        "max_exploration_steps": int(
            body.budgets.get("max_exploration_steps", settings.max_exploration_steps)
        ),
    }
    settings.llm_provider = row.kind
    settings.llm_model = row.model
    settings.llm_base_url = row.base_url
    settings.max_llm_calls = row.budget["max_llm_calls"]
    settings.max_tokens = row.budget["max_tokens"]
    settings.max_exploration_steps = row.budget["max_exploration_steps"]
    session.commit()
    return _provider_out(row)


@router.post("/demo/seed", status_code=201)
def seed_demo_project(session: Session = Depends(get_session)) -> dict[str, Any]:
    project = seed_demo(session, base_url=settings.runtime_demo_base_url())
    return project_out(session, project)


@router.get("/healthz", include_in_schema=False)
def api_healthz() -> dict[str, str]:
    return {"status": "ok", "version": settings.version}
