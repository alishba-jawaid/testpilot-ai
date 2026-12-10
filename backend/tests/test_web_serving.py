from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.testclient import TestClient

from app.web import mount_frontend


def test_frontend_fallback_does_not_capture_api_or_demo_routes(tmp_path: Path) -> None:
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<html><body>dashboard shell</body></html>")
    (dist / "assets").mkdir()
    (dist / "assets" / "app.js").write_text("console.log('dashboard')")
    demo = tmp_path / "demo"
    demo.mkdir()
    (demo / "index.html").write_text("<html><body>storefront</body></html>")

    test_app = FastAPI()

    @test_app.get("/api/v1/healthz")
    def api_health() -> dict[str, str]:
        return {"status": "ok"}

    test_app.mount("/demo", StaticFiles(directory=str(demo), html=True), name="demo")
    mount_frontend(test_app, dist)
    client = TestClient(test_app)

    assert "dashboard shell" in client.get("/").text
    assert "dashboard shell" in client.get("/projects/1/tests").text
    assert "dashboard" in client.get("/assets/app.js").text
    assert client.get("/api/v1/healthz").json() == {"status": "ok"}
    assert "storefront" in client.get("/demo/index.html").text
    assert client.get("/api/v1/unknown").status_code == 404
