#!/usr/bin/env python3
"""Browser smoke test for the built, same-origin production service."""

from __future__ import annotations

import json
import os
import re
import ssl
import urllib.request
from urllib.parse import urljoin

import certifi
from playwright.sync_api import sync_playwright


BASE_URL = os.environ.get("TESTPILOT_BASE_URL", "http://127.0.0.1:18080").rstrip("/") + "/"
SSL_CONTEXT = ssl.create_default_context(cafile=certifi.where())


def fetch(path: str) -> tuple[int, str]:
    request = urllib.request.Request(urljoin(BASE_URL, path.lstrip("/")))
    with urllib.request.urlopen(request, context=SSL_CONTEXT) as response:
        return response.status, response.read().decode()


def main() -> None:
    status, dashboard = fetch("/")
    assert status == 200
    assert '<div id="root">' in dashboard

    script_sources = re.findall(r'<script[^>]+src="([^"]+)"', dashboard)
    assert script_sources, "production dashboard should include a script bundle"
    bundles = "\n".join(fetch(source)[1] for source in script_sources)
    assert "/api/v1" in bundles
    assert "/evidence/" in bundles
    assert "127.0.0.1:8000" not in dashboard + bundles

    status, deep_link = fetch("/projects/1/tests")
    assert status == 200
    assert deep_link == dashboard

    status, storefront = fetch("/demo/")
    assert status == 200
    assert "Northwind" in storefront

    status, openapi = fetch("/openapi.json")
    assert status == 200
    assert json.loads(openapi)["info"]["title"] == "TestPilot AI"

    status, projects = fetch("/api/v1/projects")
    assert status == 200
    assert any(project["slug"] == "demo-store" for project in json.loads(projects))

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page()
        requests: list[str] = []
        page.on("request", lambda request: requests.append(request.url))
        response = page.goto(urljoin(BASE_URL, "projects/1/tests"), wait_until="networkidle")
        assert response is not None and response.ok
        assert "Tests" in page.locator("body").inner_text()
        assert all("127.0.0.1:8000" not in request for request in requests)
        browser.close()

    print("production browser smoke passed")


if __name__ == "__main__":
    main()
