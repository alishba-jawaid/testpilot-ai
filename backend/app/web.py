from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import Response

RESERVED_PREFIXES = ("api/", "demo/", "evidence/", "docs", "openapi.json", "redoc")


class SPAStaticFiles(StaticFiles):
    async def get_response(self, path: str, scope: dict) -> Response:
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code != 404 or path == "" or path.startswith(RESERVED_PREFIXES):
                raise
            return await super().get_response("index.html", scope)


def mount_frontend(app: FastAPI, dist_dir: Path) -> None:
    if not dist_dir.exists():
        return
    app.mount(
        "/",
        SPAStaticFiles(directory=str(dist_dir), html=True),
        name="frontend",
    )
