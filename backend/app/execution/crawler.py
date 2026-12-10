from __future__ import annotations

import hashlib
import json
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urljoin, urlparse

from .drivers import DeviceDriver

SKIP_EXTENSIONS = (
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".svg",
    ".webp",
    ".ico",
    ".css",
    ".js",
    ".json",
    ".pdf",
    ".zip",
    ".woff",
    ".woff2",
)


@dataclass
class ElementInfo:
    role: str
    name: str
    test_id: str | None
    tag: str


@dataclass
class ScreenData:
    path: str
    title: str
    signature: str
    elements: list[ElementInfo] = field(default_factory=list)
    screenshot_path: str | None = None


@dataclass
class Transition:
    from_path: str
    to_path: str
    label: str


@dataclass
class ExplorationResult:
    screens: list[ScreenData] = field(default_factory=list)
    transitions: list[Transition] = field(default_factory=list)
    visited: int = 0
    depth: int = 0
    truncated: bool = False
    notes: list[str] = field(default_factory=list)


def signature_for(title: str, elements: list[ElementInfo]) -> str:
    names = sorted({f"{element.role}:{element.name}" for element in elements})
    payload = json.dumps({"title": title, "elements": names}, sort_keys=True)
    return hashlib.sha1(payload.encode("utf-8")).hexdigest()


def is_crawlable(url: str, origin: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        return False
    if parsed.netloc and parsed.netloc != urlparse(origin).netloc:
        return False
    if parsed.path.lower().endswith(SKIP_EXTENSIONS):
        return False
    return True


def crawl(
    driver: DeviceDriver,
    base_url: str,
    *,
    max_steps: int = 40,
    max_depth: int = 3,
    screenshot_dir: Path | None = None,
) -> ExplorationResult:
    """Bounded breadth-first crawl of same-origin anchor links.

    Only ``href`` navigation is followed: the crawler never clicks buttons that
    could mutate state. Re-visiting a URL or seeing a repeated screen signature
    terminates that branch, so self-loops cannot spin the crawl.
    """
    result = ExplorationResult()
    origin = base_url
    start = urljoin(base_url, "index.html") if base_url.endswith("/") else base_url

    queue: deque[tuple[str, int, str | None]] = deque([(start, 0, None)])
    seen_urls: set[str] = set()
    seen_signatures: dict[str, str] = {}
    steps = 0

    while queue:
        if steps >= max_steps:
            result.truncated = True
            break
        url, depth, from_path = queue.popleft()
        if url in seen_urls or depth > max_depth:
            continue
        seen_urls.add(url)

        driver.goto(url)
        steps += 1
        snapshot = driver.snapshot_page()
        path = snapshot.get("path") or urlparse(url).path
        title = snapshot.get("title") or ""
        elements = [
            ElementInfo(
                role=item.get("role", ""),
                name=item.get("name", ""),
                test_id=item.get("test_id"),
                tag=item.get("tag", ""),
            )
            for item in snapshot.get("elements", [])
        ]
        signature = signature_for(title, elements)

        known_path = seen_signatures.get(signature)
        if known_path is not None:
            if from_path and from_path != known_path:
                result.transitions.append(Transition(from_path, known_path, "same-screen"))
            continue
        seen_signatures[signature] = path
        result.depth = max(result.depth, depth)

        screenshot_path = None
        if screenshot_dir is not None:
            slug = (path.strip("/").replace("/", "_") or "root").replace(".html", "")
            target = screenshot_dir / f"{slug}-{signature[:8]}.png"
            driver.screenshot(target)
            screenshot_path = str(target)

        result.screens.append(
            ScreenData(
                path=path,
                title=title,
                signature=signature,
                elements=elements,
                screenshot_path=screenshot_path,
            )
        )
        result.visited += 1

        for href in snapshot.get("links", []):
            if not href or href.startswith("#") or href.startswith("mailto:"):
                continue
            absolute = urljoin(url, href)
            if not is_crawlable(absolute, origin):
                continue
            if absolute in seen_urls:
                continue
            queue.append((absolute, depth + 1, path))
            result.transitions.append(Transition(path, urlparse(absolute).path, href))

        result.transitions = _dedupe(result.transitions)

    return result


def _dedupe(transitions: list[Transition]) -> list[Transition]:
    seen: set[tuple[str, str, str]] = set()
    unique: list[Transition] = []
    for item in transitions:
        key = (item.from_path, item.to_path, item.label)
        if key in seen:
            continue
        seen.add(key)
        unique.append(item)
    return unique
