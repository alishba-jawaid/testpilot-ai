from __future__ import annotations

import base64
from pathlib import Path
from typing import Any, Protocol, runtime_checkable

_PNG_1PX = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


@runtime_checkable
class DeviceDriver(Protocol):
    def launch(self, app_ref: str) -> None: ...
    def goto(self, path: str) -> None: ...
    def snapshot_page(self) -> dict[str, Any]: ...
    def hierarchy(self) -> dict[str, Any]: ...
    def screenshot(self, path: Path) -> Path: ...
    def tap(self, test_id: str) -> None: ...
    def type(self, test_id: str, text: str) -> None: ...
    def swipe(self, direction: str) -> None: ...
    def back(self) -> None: ...
    def wait_for(self, test_id: str, timeout_ms: int) -> None: ...
    def text(self, test_id: str) -> str: ...
    def visible(self, test_id: str) -> bool: ...
    def console_errors(self) -> list[str]: ...
    def logs(self) -> list[str]: ...
    def close(self) -> None: ...


class FakeAndroidDriver:
    """Deterministic simulated Android device used for tests and 'simulated' runs."""

    name = "android-sim"

    def __init__(self) -> None:
        self.screen = "login"
        self.fields: dict[str, str] = {}
        self.error = ""
        self.console: list[str] = []
        self.log: list[str] = ["I/FakeAndroidDriver: booted Pixel 8 API 35 (simulated)"]
        self._launched = False

    def launch(self, app_ref: str) -> None:
        self._launched = True
        self.screen = "login"
        self.log.append(f"I/ActivityManager: launched {app_ref}")

    def goto(self, path: str) -> None:
        self.screen = "login" if "index" in path or path in {"", "/"} else "login"

    def hierarchy(self) -> dict[str, Any]:
        return {"screen": self.screen, "elements": self.snapshot_page()["elements"]}

    def snapshot_page(self) -> dict[str, Any]:
        elements = [
            {"role": "input", "name": "Email", "test_id": "email", "tag": "edit"},
            {"role": "input", "name": "Password", "test_id": "password", "tag": "edit"},
            {"role": "button", "name": "Sign in", "test_id": "login-submit", "tag": "button"},
        ]
        if self.error:
            elements.append(
                {"role": "text", "name": self.error, "test_id": "login-error", "tag": "text"}
            )
        if self.screen == "home":
            elements = [{"role": "text", "name": "Home", "test_id": "home", "tag": "text"}]
        return {
            "title": "Northwind Android",
            "path": self.screen,
            "elements": elements,
            "links": [],
        }

    def screenshot(self, path: Path) -> Path:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(_PNG_1PX)
        return path

    def tap(self, test_id: str) -> None:
        if test_id != "login-submit":
            raise LookupError(f"Simulated element not found: {test_id}")
        password = self.fields.get("password", "")
        if len(password) >= 8:
            self.screen = "home"
            self.error = ""
        else:
            self.error = "Password must be at least 8 characters"

    def type(self, test_id: str, text: str) -> None:
        self.fields[test_id] = text

    def swipe(self, direction: str) -> None: ...

    def back(self) -> None:
        if self.screen == "home":
            self.screen = "login"

    def wait_for(self, test_id: str, timeout_ms: int) -> None:
        if not self.visible(test_id):
            raise TimeoutError(f"Simulated element '{test_id}' did not appear")

    def text(self, test_id: str) -> str:
        if test_id == "login-error":
            return self.error
        if test_id == "home":
            return "Home" if self.screen == "home" else ""
        return self.fields.get(test_id, "")

    def visible(self, test_id: str) -> bool:
        if test_id == "login-error":
            return bool(self.error)
        if test_id == "home":
            return self.screen == "home"
        return test_id in {"email", "password", "login-submit"} and self.screen == "login"

    def console_errors(self) -> list[str]:
        return list(self.console)

    def logs(self) -> list[str]:
        return list(self.log)

    def close(self) -> None:
        self.log.append("I/FakeAndroidDriver: session closed")


class AppiumAndroidDriver:
    """Real Appium/UiAutomator2 adapter. Requires adb, Appium, and a device.

    Not exercised by the default demo because this machine has no Android SDK; the
    contract tests run against FakeAndroidDriver instead.
    """

    requires = ("adb", "appium", "device")

    def __init__(self, appium_url: str, capabilities: dict[str, Any]) -> None:
        try:
            from appium import webdriver  # type: ignore
        except ImportError as exc:  # pragma: no cover - depends on optional install
            raise RuntimeError(
                "Appium client is not installed; pip install Appium-Python-Client"
            ) from exc
        self._webdriver = webdriver
        self._url = appium_url
        self._capabilities = capabilities
        self.driver: Any = None

    def launch(self, app_ref: str) -> None:
        caps = {**self._capabilities, "app": app_ref}
        self.driver = self._webdriver.Remote(self._url, caps)

    def goto(self, path: str) -> None:  # noqa: ARG002 - deep links are app specific
        self.driver.activate_app(self._capabilities.get("appPackage", ""))

    def hierarchy(self) -> dict[str, Any]:
        return {"xml": self.driver.page_source}

    def snapshot_page(self) -> dict[str, Any]:
        return {
            "title": self.driver.current_activity,
            "path": self.driver.current_activity,
            "elements": [],
            "links": [],
        }

    def screenshot(self, path: Path) -> Path:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(self.driver.get_screenshot_as_png())
        return path

    def _find(self, test_id: str) -> Any:
        from appium.webdriver.common.appiumby import AppiumBy  # type: ignore

        return self.driver.find_element(AppiumBy.ACCESSIBILITY_ID, test_id)

    def tap(self, test_id: str) -> None:
        self._find(test_id).click()

    def type(self, test_id: str, text: str) -> None:
        self._find(test_id).send_keys(text)

    def swipe(self, direction: str) -> None:
        size = self.driver.get_window_size()
        x, y = size["width"] // 2, size["height"] // 2
        delta = {
            "up": (0, -y // 2),
            "down": (0, y // 2),
            "left": (-x // 2, 0),
            "right": (x // 2, 0),
        }[direction]
        self.driver.swipe(x, y, x + delta[0], y + delta[1])

    def back(self) -> None:
        self.driver.back()

    def wait_for(self, test_id: str, timeout_ms: int) -> None:
        from selenium.webdriver.support.ui import WebDriverWait  # type: ignore

        WebDriverWait(self.driver, timeout_ms / 1000).until(lambda d: self._find(test_id))

    def text(self, test_id: str) -> str:
        return self._find(test_id).text

    def visible(self, test_id: str) -> bool:
        try:
            return self._find(test_id).is_displayed()
        except Exception:  # noqa: BLE001 - appium raises driver-specific errors
            return False

    def console_errors(self) -> list[str]:
        return []

    def logs(self) -> list[str]:
        try:
            return [entry["message"] for entry in self.driver.get_log("logcat")]
        except Exception:  # noqa: BLE001
            return []

    def close(self) -> None:
        if self.driver is not None:
            self.driver.quit()
