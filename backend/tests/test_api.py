from __future__ import annotations

import time
import uuid
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import db
from app.config import settings
from app.main import app
from app.models import Base, Defect, Requirement


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'api.db'}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    Base.metadata.create_all(engine)
    TestSession = sessionmaker(bind=engine, expire_on_commit=False, future=True)
    monkeypatch.setattr(db, "engine", engine)
    monkeypatch.setattr(db, "SessionLocal", TestSession)
    evidence = tmp_path / "evidence"
    evidence.mkdir()
    monkeypatch.setattr(settings, "evidence_dir", evidence)

    with TestClient(app) as test_client:
        yield test_client


def create_android_project(client: TestClient, *, slug: str | None = None) -> dict:
    slug = slug or f"android-{uuid.uuid4().hex[:8]}"
    response = client.post(
        "/api/v1/projects",
        json={
            "slug": slug,
            "name": "Android checkout",
            "platform": "android",
            "package_name": "com.northwind.store",
            "target_url": "http://127.0.0.1:8000/",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def add_requirements(project_id: int, count: int = 2) -> None:
    session = db.SessionLocal()
    try:
        for index in range(1, count + 1):
            session.add(
                Requirement(
                    project_id=project_id,
                    key=f"REQ-{index:03d}",
                    title=f"Requirement {index}",
                    acceptance_criteria=["Observable behaviour is specified."],
                )
            )
        session.commit()
    finally:
        session.close()


def test_health_and_openapi(client: TestClient) -> None:
    assert client.get("/healthz").json()["status"] == "ok"
    paths = client.get("/openapi.json").json()["paths"]
    assert "/api/v1/projects" in paths
    assert "/api/v1/workflows" in paths


def test_project_crud_and_error_shape(client: TestClient) -> None:
    project = create_android_project(client)
    assert project["counts"] == {"requirements": 0, "tests": 0, "defects": 0}

    updated = client.patch(f"/api/v1/projects/{project['id']}", json={"name": "Renamed"}).json()
    assert updated["name"] == "Renamed"

    missing = client.get("/api/v1/projects/99999")
    assert missing.status_code == 404
    body = missing.json()
    assert set(body["error"]) == {"code", "message", "request_id"}


def test_project_target_url_is_allowlisted(client: TestClient) -> None:
    response = client.post(
        "/api/v1/projects",
        json={
            "slug": f"unsafe-{uuid.uuid4().hex[:8]}",
            "name": "Unsafe target",
            "target_url": "http://169.254.169.254/latest/meta-data",
        },
    )

    assert response.status_code == 422
    assert "allowlist" in response.json()["error"]["message"].lower()


def test_provider_endpoint_is_allowlisted(client: TestClient) -> None:
    response = client.put(
        "/api/v1/settings/provider",
        json={
            "kind": "openai",
            "model": "gpt-4o-mini",
            "base_url": "https://attacker.example/v1",
            "budgets": {},
        },
    )

    assert response.status_code == 422
    assert "allowlist" in response.json()["error"]["message"].lower()


def test_demo_seed_is_idempotent(client: TestClient) -> None:
    first = client.post("/api/v1/demo/seed")
    second = client.post("/api/v1/demo/seed")

    assert first.status_code == 201
    assert first.json()["id"] == second.json()["id"]
    assert first.json()["slug"] == "demo-store"
    assert first.json()["counts"]["requirements"] == 6


def test_workflow_reaches_approval_then_completes(client: TestClient) -> None:
    project = create_android_project(client)
    add_requirements(project["id"])

    started = client.post(
        "/api/v1/workflows",
        json={"project_id": project["id"], "auto_approve": False},
    )
    assert started.status_code == 202
    workflow_id = started.json()["id"]

    duplicated = client.post(
        "/api/v1/workflows", json={"project_id": project["id"], "auto_approve": False}
    )
    assert duplicated.status_code == 409

    deadline = time.time() + 20
    workflow = client.get(f"/api/v1/workflows/{workflow_id}").json()
    while workflow["status"] not in {"awaiting_approval", "failed"} and time.time() < deadline:
        time.sleep(0.2)
        workflow = client.get(f"/api/v1/workflows/{workflow_id}").json()

    assert workflow["status"] == "awaiting_approval", workflow
    pending = workflow["pending_approval"]["tests"]
    assert len(pending) >= 12

    decisions = [
        {"test_id": item["id"], "decision": "approve"}
        for item in pending
        if item["key"] != "TC-007"
    ]
    approved = client.post(
        f"/api/v1/workflows/{workflow_id}/approve", json={"decisions": decisions}
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "completed"
    assert approved.json()["tokens_used"] > 0

    runs = client.get(f"/api/v1/projects/{project['id']}/runs").json()
    assert runs
    run = client.get(f"/api/v1/runs/{runs[0]['id']}").json()
    assert run["scheduled"] == len(decisions)
    assert run["results"]
    statuses = {result["status"] for result in run["results"]}
    assert statuses & {"passed", "failed", "passed_after_retry"}

    metrics = client.get(f"/api/v1/projects/{project['id']}/metrics/overview").json()
    assert metrics["pass_rate"] is not None
    assert metrics["counts"]["total_tests"] == 13

    defects = client.get(f"/api/v1/projects/{project['id']}/defects").json()
    assert defects
    assert defects[0]["adjudication"] == "pending"


def test_defect_adjudication_changes_precision(client: TestClient) -> None:
    project = create_android_project(client)
    session = db.SessionLocal()
    try:
        defect = Defect(
            project_id=project["id"], key="DEF-100", summary="Broken total", feature="cart"
        )
        session.add(defect)
        session.commit()
        defect_id = defect.id
    finally:
        session.close()

    metrics = client.get(f"/api/v1/projects/{project['id']}/metrics/overview").json()
    assert metrics["precision"] is None

    patched = client.patch(f"/api/v1/defects/{defect_id}", json={"adjudication": "confirmed"})
    assert patched.status_code == 200
    metrics = client.get(f"/api/v1/projects/{project['id']}/metrics/overview").json()
    assert metrics["precision"] == 1.0


def test_settings_never_expose_keys(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("TESTPILOT_OPENAI_API_KEY", raising=False)
    current = client.get("/api/v1/settings/provider").json()
    assert current["has_key"] is False
    assert "api_key" not in current

    updated = client.put(
        "/api/v1/settings/provider",
        json={
            "kind": "openai",
            "model": "gpt-4o-mini",
            "base_url": "https://api.openai.com/v1",
            "temperature": 0,
            "budgets": {"max_llm_calls": 10, "max_tokens": 1000, "max_exploration_steps": 5},
        },
    ).json()
    assert updated["kind"] == "openai"
    assert updated["has_key"] is False
    assert "secret" not in str(updated).lower()
