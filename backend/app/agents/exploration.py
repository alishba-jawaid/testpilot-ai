from __future__ import annotations

from typing import Any
from urllib.parse import urlparse

from sqlalchemy import select

from ..execution.crawler import crawl
from ..models import Screen
from ..workflow.engine import WorkflowContext

SYSTEM = "You plan bounded UI exploration. Never claim complete coverage."


def run_exploration(ctx: WorkflowContext) -> dict[str, Any]:
    base_url = ctx.project.target_url
    if not base_url:
        raise ValueError("project has no target_url to explore")

    evidence_root = ctx.settings.evidence_dir
    shot_dir = evidence_root / "screens" / ctx.project.slug
    driver = ctx.make_driver()
    try:
        if ctx.project.platform == "android":
            driver.launch(ctx.project.package_name or ctx.project.slug)
        result = crawl(
            driver,
            base_url,
            max_steps=ctx.settings.max_exploration_steps,
            max_depth=ctx.settings.max_exploration_depth,
            screenshot_dir=shot_dir,
        )
    finally:
        driver.close()

    existing = {
        screen.signature: screen
        for screen in ctx.session.scalars(select(Screen).where(Screen.project_id == ctx.project.id))
    }
    created = 0
    for item in result.screens:
        row = existing.get(item.signature)
        relative = None
        if item.screenshot_path:
            relative = f"screens/{ctx.project.slug}/{item.screenshot_path.split('/')[-1]}"
        if row is None:
            row = Screen(
                project_id=ctx.project.id,
                path=item.path,
                title=item.title,
                signature=item.signature,
                elements=[element.__dict__ for element in item.elements],
                screenshot_path=relative,
                depth=result.depth,
            )
            ctx.session.add(row)
            created += 1
        else:
            row.visit_count += 1
            row.path = item.path
            row.title = item.title
            row.elements = [element.__dict__ for element in item.elements]
            row.screenshot_path = row.screenshot_path or relative

    ctx.session.flush()
    screens = list(ctx.session.scalars(select(Screen).where(Screen.project_id == ctx.project.id)))
    for screen in screens:
        links = [
            transition for transition in result.transitions if transition.from_path == screen.path
        ]
        screen.transitions = [
            {"from": item.from_path, "to": item.to_path, "label": item.label} for item in links
        ]

    ctx.session.commit()
    return {
        "screens": len(screens),
        "created": created,
        "visited": result.visited,
        "depth": result.depth,
        "truncated": result.truncated,
        "transitions": len(result.transitions),
        "base_host": urlparse(base_url).netloc,
        "note": "Coverage is limited to same-origin links discovered from the entry screen.",
    }
