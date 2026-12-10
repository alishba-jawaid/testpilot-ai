from __future__ import annotations

import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db
from .api.routes import router
from .config import settings
from .schemas import error_payload
from .seed import seed_demo
from .web import mount_frontend

REPO_ROOT = Path(__file__).resolve().parents[2]
DEMO_DIR = REPO_ROOT / "demo-app"
FRONTEND_DIR = REPO_ROOT / "frontend" / "dist"


def seed_live_demo() -> None:
    if not settings.seed_demo:
        return
    session = db.SessionLocal()
    try:
        seed_demo(session, base_url=settings.runtime_demo_base_url())
    finally:
        session.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.ensure_dirs()
    db.init_db()
    seed_live_demo()
    yield


app = FastAPI(
    title="TestPilot AI",
    version=settings.version,
    description=(
        "Autonomous, evidence-driven QA agent. Exploration, test design, human approval, "
        "allowlisted execution, investigation and metrics computed from persisted results."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_id_middleware(request: Request, call_next: Any) -> Any:
    request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
    request.state.request_id = request_id
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    return response


def _request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "-")


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=error_payload(str(exc.status_code), str(exc.detail), _request_id(request)),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content=error_payload("validation_error", str(exc.errors()), _request_id(request)),
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content=error_payload(
            "internal_error", f"{type(exc).__name__}: {exc}", _request_id(request)
        ),
    )


@app.get("/healthz", tags=["system"])
def healthz() -> dict[str, str]:
    return {"status": "ok", "version": settings.version}


@app.get("/readyz", tags=["system"])
def readyz() -> dict[str, str]:
    settings.ensure_dirs()
    return {"status": "ok"}


app.include_router(router)

settings.ensure_dirs()
if DEMO_DIR.exists():
    app.mount("/demo", StaticFiles(directory=str(DEMO_DIR), html=True), name="demo")
app.mount("/evidence", StaticFiles(directory=str(settings.evidence_dir)), name="evidence")
mount_frontend(app, FRONTEND_DIR)
