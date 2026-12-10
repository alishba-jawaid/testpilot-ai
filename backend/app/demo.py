"""One-command, self-contained demo.

Serves the bundled storefront, seeds the benchmark project, runs the full
requirements -> exploration -> design -> approval -> execution -> investigation
pipeline with the deterministic mock provider, and prints database-derived metrics.

The run uses --auto-approve semantics and is recorded as such on the workflow.
"""
from __future__ import annotations

import functools
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .config import settings
from .db import SessionLocal, init_db
from .execution.playwright_driver import PlaywrightWebDriver
from .metrics.engine import compute_metrics
from .models import BenchmarkDefect, Defect, ExecutionRun, TestResult, WorkflowRun
from .seed import REPO_ROOT, seed_demo
from .workflow.engine import advance, start_run


class _QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args, **_kwargs) -> None:
        return


def _serve(directory: Path) -> tuple[ThreadingHTTPServer, str]:
    handler = functools.partial(_QuietHandler, directory=str(directory))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_port}/"


def _pct(value: float | None) -> str:
    return "—" if value is None else f"{value * 100:.1f}%"


def main() -> int:
    init_db()
    server, base_url = _serve(REPO_ROOT / "demo-app")
    session = SessionLocal()
    try:
        project = seed_demo(session, base_url=base_url)
        project.target_url = base_url
        session.commit()

        print(f"Demo storefront: {base_url}")
        print(f"Project: #{project.id} {project.name}")
        print("Starting workflow (auto-approve; audited on the run)...")

        run = start_run(
            session,
            project,
            auto_approve=True,
            actor="make demo",
            selection={"mode": "all_approved"},
            settings=settings,
        )
        finished = advance(
            session,
            run.id,
            settings=settings,
            driver_factory=lambda _project: PlaywrightWebDriver(base_url),
        )

        execution = (
            session.query(ExecutionRun)
            .filter_by(workflow_id=finished.id)
            .order_by(ExecutionRun.id.desc())
            .first()
        )
        metrics = compute_metrics(session, project.id, execution.id if execution else None)
        all_results = (
            session.query(TestResult).filter_by(execution_id=execution.id).all()
            if execution
            else []
        )
        results = list({result.test_case_id: result for result in all_results}.values())

        print(f"\nWorkflow #{finished.id}: {finished.status}  (tokens: {finished.tokens_used})")
        print(f"Tests scheduled: {execution.scheduled if execution else 0}")
        for status in ("passed", "failed", "skipped", "blocked", "passed_after_retry"):
            count = sum(1 for result in results if result.status == status)
            if count:
                print(f"  {status:20s} {count}")
        print(f"Pass rate:          {_pct(metrics['pass_rate'])}")
        print(f"First-attempt rate: {_pct(metrics['first_attempt_pass_rate'])}")
        print(f"Recall (seeded):    {_pct(metrics['recall'])}")
        print(f"Precision:          {_pct(metrics['precision'])} (requires human adjudication)")

        defects = session.query(Defect).filter_by(project_id=project.id).all()
        ground_truth = session.query(BenchmarkDefect).filter_by(project_id=project.id).all()
        detected = {defect.feature for defect in defects}
        print("\nSeeded defects:")
        for item in ground_truth:
            mark = "detected" if item.feature in detected else "missed"
            print(f"  {item.key} [{item.severity:8s}] {item.feature:20s} {mark}")

        readiness = metrics["release_readiness"]
        print(f"\nRelease readiness: {readiness['status']}")
        for reason in readiness["reasons"]:
            print(f"  - {reason}")
        print("\nRun `make dev` and open http://127.0.0.1:5173 to inspect the dashboard.")

        workflow = session.get(WorkflowRun, finished.id)
        return 0 if workflow is not None and workflow.status == "completed" else 1
    finally:
        session.close()
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    raise SystemExit(main())
