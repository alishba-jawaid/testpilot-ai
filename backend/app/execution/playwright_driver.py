from __future__ import annotations

from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlparse

from playwright.sync_api import sync_playwright


class PlaywrightWebDriver:
    """Real Chromium driver used for the benchmark storefront and mobile-web targets."""

    name = "playwright-chromium"

    def __init__(
        self,
        base_url: str,
        *,
        headless: bool = True,
        viewport: dict[str, int] | None = None,
        allowed_hosts: set[str] | None = None,
    ):
        self.base_url = base_url
        base_host = urlparse(base_url).hostname
        self._allowed_hosts = allowed_hosts or ({base_host} if base_host else set())
        self._pw = sync_playwright().start()
        self._browser = self._pw.chromium.launch(headless=headless)
        self._context = self._browser.new_context(
            viewport=viewport or {"width": 1280, "height": 900}
        )
        self._context.route("**/*", self._guard_request)
        self.page = self._context.new_page()
        self._console_errors: list[str] = []
        self.page.on("console", self._on_console)
        self.page.on("pageerror", self._on_page_error)

    def _guard_request(self, route: Any) -> None:
        hostname = urlparse(route.request.url).hostname
        if hostname and hostname.lower() not in self._allowed_hosts:
            route.abort("blockedbyclient")
            return
        route.continue_()

    def _on_console(self, message: Any) -> None:
        if message.type == "error":
            self._console_errors.append(message.text)

    def _on_page_error(self, error: Any) -> None:
        self._console_errors.append(f"pageerror: {error}")

    def _absolute(self, path: str) -> str:
        return urljoin(self.base_url, path)

    def launch(self, app_ref: str) -> None:
        self.page.goto(self._absolute(app_ref), wait_until="load")

    def goto(self, path: str) -> None:
        self.page.goto(self._absolute(path), wait_until="load")

    def snapshot_page(self) -> dict[str, Any]:
        script = """
        () => {
          const selector = 'a,button,input,select,textarea,[role=button],[data-testid]';
          const els = [...document.querySelectorAll(selector)].map((el) => ({
            role: el.getAttribute('role') || el.tagName.toLowerCase(),
            name: (
              el.innerText ||
              el.getAttribute('aria-label') ||
              el.getAttribute('placeholder') ||
              el.value ||
              ''
            ).trim().slice(0, 100),
            test_id: el.getAttribute('data-testid'),
            tag: el.tagName.toLowerCase(),
          })).filter((el) => el.name || el.test_id);
          const links = [...document.querySelectorAll('a[href]')]
            .map((a) => a.getAttribute('href'));
          return {
            title: document.title,
            path: location.pathname,
            elements: els,
            links,
          };
        }
        """
        return self.page.evaluate(script)

    def hierarchy(self) -> dict[str, Any]:
        return {"path": self.page.url, "elements": self.snapshot_page()["elements"]}

    def screenshot(self, path: Path) -> Path:
        path.parent.mkdir(parents=True, exist_ok=True)
        self.page.screenshot(path=str(path), full_page=True)
        return path

    def _locator(self, test_id: str) -> Any:
        return self.page.get_by_test_id(test_id).first

    def tap(self, test_id: str) -> None:
        self._locator(test_id).click(timeout=5_000)

    def type(self, test_id: str, text: str) -> None:
        self._locator(test_id).fill(text, timeout=5_000)

    def swipe(self, direction: str) -> None:
        self.page.mouse.wheel(0, -600 if direction == "up" else 600)

    def back(self) -> None:
        self.page.go_back(wait_until="load")

    def wait_for(self, test_id: str, timeout_ms: int) -> None:
        self._locator(test_id).wait_for(state="visible", timeout=timeout_ms)

    def text(self, test_id: str) -> str:
        return self._locator(test_id).inner_text(timeout=5_000)

    def visible(self, test_id: str) -> bool:
        try:
            return self._locator(test_id).is_visible(timeout=1_000)
        except Exception:  # noqa: BLE001 - playwright raises TimeoutError variants
            return False

    def console_errors(self) -> list[str]:
        return list(self._console_errors)

    def logs(self) -> list[str]:
        return []

    def close(self) -> None:
        try:
            self._context.close()
            self._browser.close()
        finally:
            self._pw.stop()

    @staticmethod
    def same_origin(url: str, origin: str) -> bool:
        return urlparse(url).netloc in {"", urlparse(origin).netloc}
