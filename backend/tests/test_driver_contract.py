from __future__ import annotations

from pathlib import Path

from app.execution.crawler import crawl
from app.execution.drivers import FakeAndroidDriver
from app.execution.playwright_driver import PlaywrightWebDriver


def test_playwright_driver_signs_in_and_captures_evidence(demo_server: str, tmp_path: Path) -> None:
    driver = PlaywrightWebDriver(demo_server)
    try:
        driver.goto("index.html")
        driver.type("email", "demo@testpilot.dev")
        driver.type("password", "demo1234")
        driver.tap("login-submit")
        driver.wait_for("nav-catalog", 5_000)

        assert driver.visible("nav-catalog")
        screenshot = driver.screenshot(tmp_path / "login.png")
        assert screenshot.exists() and screenshot.stat().st_size > 0
    finally:
        driver.close()


def test_fake_android_driver_satisfies_contract() -> None:
    driver = FakeAndroidDriver()
    driver.launch("com.northwind.store")
    driver.type("email", "demo@testpilot.dev")
    driver.type("password", "demo1234")
    driver.tap("login-submit")

    assert driver.visible("home")
    assert driver.text("home") == "Home"
    assert any("simulated" in line for line in driver.logs())


def test_fake_android_driver_rejects_short_password() -> None:
    driver = FakeAndroidDriver()
    driver.launch("com.northwind.store")
    driver.type("password", "Pass123")
    driver.tap("login-submit")

    assert driver.visible("login-error")
    assert "at least 8" in driver.text("login-error")


def test_playwright_console_errors_are_captured(demo_server: str) -> None:
    driver = PlaywrightWebDriver(demo_server)
    try:
        driver.goto("search.html")
        driver.type("search-input", "\U0001f600")
        driver.tap("search-submit")
        driver.page.wait_for_timeout(300)

        assert any("grapheme" in error for error in driver.console_errors())
    finally:
        driver.close()


def test_crawler_finds_screens_and_dedupes(demo_server: str, tmp_path: Path) -> None:
    driver = PlaywrightWebDriver(demo_server)
    try:
        result = crawl(
            driver,
            demo_server,
            max_steps=8,
            max_depth=2,
            screenshot_dir=tmp_path / "shots",
        )
    finally:
        driver.close()

    paths = [screen.path for screen in result.screens]
    assert "/index.html" in paths
    assert paths.count("/catalog.html") == 1
    assert len({screen.signature for screen in result.screens}) == len(result.screens)
    assert len(result.screens) >= 6
    assert result.transitions
    assert result.truncated is True
    screenshots = [screen.screenshot_path for screen in result.screens]
    assert len(set(screenshots)) == len(screenshots)
    assert all(Path(path).exists() for path in screenshots)


def test_crawler_terminates_on_self_loop(site_factory) -> None:
    url = site_factory(
        {
            "index.html": (
                "<html><title>Loop</title>"
                "<body><a href='index.html'>again</a></body></html>"
            ),
        }
    )
    driver = PlaywrightWebDriver(url)
    try:
        result = crawl(driver, url, max_steps=10, max_depth=5)
    finally:
        driver.close()

    assert result.visited == 1
    assert result.truncated is False
