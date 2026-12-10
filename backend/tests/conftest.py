from __future__ import annotations

import functools
import threading
from collections.abc import Callable, Iterator
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.models import Base

DEMO_DIR = Path(__file__).resolve().parents[2] / "demo-app"


@pytest.fixture()
def db_session() -> Iterator[Session]:
    engine = create_engine("sqlite://", future=True)
    Base.metadata.create_all(engine)
    with Session(engine, expire_on_commit=False) as session:
        yield session


class _QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args, **_kwargs) -> None:  # noqa: D102 - silence test server
        return


def _serve(directory: Path) -> Iterator[str]:
    handler = functools.partial(_QuietHandler, directory=str(directory))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}/"
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)


@pytest.fixture(scope="session")
def demo_server() -> Iterator[str]:
    yield from _serve(DEMO_DIR)


@pytest.fixture()
def site_factory(tmp_path: Path) -> Callable[[dict[str, str]], str]:
    def make(pages: dict[str, str]) -> str:
        root = tmp_path / "site"
        root.mkdir(exist_ok=True)
        for name, html in pages.items():
            (root / name).write_text(html)
        generator = _serve(root)
        url = next(generator)
        make._generators.append(generator)  # type: ignore[attr-defined]
        return url

    make._generators = []  # type: ignore[attr-defined]
    yield make
    for generator in make._generators:  # type: ignore[attr-defined]
        try:
            next(generator)
        except StopIteration:
            pass
