from __future__ import annotations

from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app import db
from app.config import Settings
from app.main import seed_live_demo
from app.models import Base, Project


def test_runtime_demo_url_prefers_render_external_url() -> None:
    config = Settings(demo_base_url=None)

    assert (
        config.runtime_demo_base_url("https://demo.onrender.com")
        == "https://demo.onrender.com/demo/"
    )


def test_runtime_demo_url_preserves_explicit_configuration() -> None:
    config = Settings(demo_base_url="https://custom.example/store/")

    assert config.runtime_demo_base_url("https://demo.onrender.com") == (
        "https://custom.example/store/"
    )


def test_live_demo_seed_is_opt_in_and_idempotent(
    tmp_path: Path, monkeypatch
) -> None:
    engine = create_engine(f"sqlite:///{tmp_path / 'live.db'}", future=True)
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine, expire_on_commit=False, future=True)
    monkeypatch.setattr(db, "SessionLocal", session_factory)
    monkeypatch.setattr(
        "app.main.settings",
        Settings(
            seed_demo=True,
            demo_base_url="https://demo.onrender.com/demo/",
            database_url=f"sqlite:///{tmp_path / 'live.db'}",
        ),
    )

    seed_live_demo()
    seed_live_demo()

    with Session(engine) as session:
        projects = session.query(Project).all()
        assert len(projects) == 1
        assert projects[0].target_url == "https://demo.onrender.com/demo/"
