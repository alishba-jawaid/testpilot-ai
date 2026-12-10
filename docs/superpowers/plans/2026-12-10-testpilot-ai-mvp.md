# TestPilot AI MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a runnable, evidence-driven QA platform: requirements → real browser exploration → generated tests/edge cases → human approval → allowlisted execution with screenshots → failure triage → defect reports → database-derived metrics → React dashboard.

**Architecture:** FastAPI + SQLAlchemy/SQLite backend with a persisted DAG workflow runner, a provider-agnostic LLM layer whose default implementation is deterministic (`MockProvider`), a `DeviceDriver` protocol with real Playwright and simulated Android implementations, and a React/Vite dashboard. A bundled storefront with five seeded defects serves as the executable benchmark.

**Tech Stack:** Python 3.13, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, Playwright (Python), pytest; React 19, TypeScript, Vite, Tailwind, TanStack Query, React Router, Recharts, Vitest; Docker Compose, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-10-testpilot-ai-design.md`

## Global Constraints

- No secret may appear in code, fixtures, logs, screenshots, or the DB. Provider keys resolve from env only.
- Metrics are computed from persisted rows, never from LLM output. Zero denominator ⇒ `None`, not `0`.
- A critical open defect blocks release readiness even at 100% pass rate.
- Unknown DSL actions are rejected before execution. Generated Python is never executed by the server.
- Every failure keeps its original evidence; retries are separate `TestResult` rows with `attempt > 1`.
- Demo runs use an audited `--auto-approve`; interactive runs stop at the gate.
- Python 3.13, Node 24, SQLite; all commands run from repo root unless stated.
- Timezone: UTC ISO-8601 for all timestamps.

## Review Focus

1. A run is started twice (double-click / retry) — the second must not duplicate results or corrupt the scheduled count; idempotency on `WorkflowRun` status.
2. A test is approved with no automation program or executes after its case is rejected — must be skipped with a recorded reason, not crash the run.
3. The crawler hits a page with infinite links or a self-loop — must terminate at the step/depth budget and persist partial screens.
4. All tests blocked/skipped (nothing passed or failed) — pass rate must be `None` with a clear reason, and the UI must not show `0%` or `NaN`.
5. A retry passes after an initial failure — final status passed-after-retry, `first_attempt=False`, flake candidate recorded, original failure evidence intact.

---

### Task 0: Repository skeleton, tooling, and health endpoint

**Files:**
- Create: `.gitignore`, `.env.example`, `Makefile`, `README.md` (stub), `backend/pyproject.toml`, `backend/app/__init__.py`, `backend/app/config.py`, `backend/app/main.py`, `backend/tests/test_health.py`
- Create: `frontend/` (Vite scaffold), `demo-app/` placeholder, `docs/` index

**Interfaces:**
- Produces: `app.config.Settings` (pydantic-settings; fields: `env`, `database_url`, `evidence_dir`, `upload_dir`, `cors_origins`, `llm_provider`, `llm_model`, `llm_base_url`, `llm_timeout_s`, `llm_max_retries`, `max_llm_calls`, `max_tokens`, `max_exploration_steps`, `max_retries`, `demo_base_url`), `app.main.app`.

- [ ] **Step 1: Write the failing test** — `test_healthz_returns_ok`: `TestClient(app).get("/healthz").json() == {"status": "ok", "version": "0.1.0"}`.
- [ ] **Step 2: Run it and confirm 404/import failure.**
- [ ] **Step 3: Implement** `Settings` with `pydantic-settings`, `app = FastAPI(title="TestPilot AI", version="0.1.0")`, `/healthz`, `/readyz`, CORS from `cors_origins`.
- [ ] **Step 4: Run `pytest backend/tests/test_health.py -v` — pass.**
- [ ] **Step 5: Scaffold** Vite React-TS app at `frontend/` with Tailwind, TanStack Query, React Router, Recharts, Vitest. `npm run build` must pass.
- [ ] **Step 6: Add** Makefile targets `bootstrap`, `dev`, `test`, `lint`, `demo`; `.env.example` keys `TESTPILOT_*`; commit.

---

### Task 1: Database, models, and migrations

**Files:**
- Create: `backend/app/db.py`, `backend/app/models.py`, `backend/alembic.ini`, `backend/migrations/` (Alembic init), `backend/tests/test_models.py`

**Interfaces:**
- Produces: `Base`, `engine`, `SessionLocal`, `get_db()`; models `Project, Requirement, Screen, TestCase, EdgeCase, WorkflowRun, NodeRun, ExecutionRun, TestResult, StepResult, Defect, MetricSnapshot, ProviderConfig, BenchmarkDefect` with the columns in spec §5.1. Enums as `str, Enum`: `RunStatus`, `TestStatus`, `ReviewStatus`, `FailureCategory` (the ten from spec §5.5), `Severity`, `Adjudication`.

- [ ] **Step 1: Failing test** — create project + requirement with JSON list fields; assert round-trip, `created_at` default, and that `TestCase.key` is unique per project.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** models with `Mapped[...]` typing, JSON columns for lists/objects, `UniqueConstraint("project_id", "key")`, `ondelete="CASCADE"` on project FKs.
- [ ] **Step 4: Pass tests.** Generate the initial Alembic revision; `alembic upgrade head` works on a temp DB.
- [ ] **Step 5: Commit.**

---

### Task 2: Seed the demo project, requirements, and benchmark ground truth

**Files:**
- Create: `backend/app/seed.py`, `backend/tests/test_seed.py`
- Create: `demo-app/index.html`, `login.html`, `catalog.html`, `product.html`, `cart.html`, `checkout.html`, `orders.html`, `search.html`, `app.js`, `styles.css`, `ground-truth.json`

**Interfaces:**
- Produces: `seed_demo(db) -> Project` (idempotent by slug `demo-store`), `DEMO_REQUIREMENTS: list[dict]`, `DEMO_BASE_URL = "/demo/"`.
- Demo app conventions used by all later tasks: `data-testid` attributes `email`, `password`, `login-submit`, `login-error`, `nav-catalog`, `nav-cart`, `nav-orders`, `nav-search`, `product-add`, `cart-subtotal`, `cart-shipping`, `cart-total`, `coupon`, `coupon-apply`, `coupon-error`, `checkout-submit`, `order-date`, `search-input`, `search-submit`, `search-results`; localStorage cart; seeded defects D1–D5 exactly as spec §5.8.

- [ ] **Step 1: Failing test** — `seed_demo` twice yields one project with 6 requirements; at least two requirements carry `ambiguity_flags`; keys are `REQ-001..006`.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** requirements (auth, cart totals, coupon validation, order history format, search robustness, session persistence) and idempotent seeding.
- [ ] **Step 4: Build the demo storefront** with the five defects and `ground-truth.json` (`[{key, feature, severity, detection_signal}]`).
- [ ] **Step 5: Pass tests**, serve at `/demo` via `StaticFiles`, click through manually.
- [ ] **Step 6: Commit.**

---

### Task 3: Provider layer with deterministic mock and budgeted client

**Files:**
- Create: `backend/app/ai/base.py`, `backend/app/ai/mock.py`, `backend/app/ai/openai_compat.py`, `backend/app/ai/factory.py`, `backend/app/ai/client.py`, `backend/tests/test_providers.py`

**Interfaces:**
- Produces: `LLMResult(data: dict, usage: Usage(prompt_tokens:int, completion_tokens:int), model:str, latency_ms:int)`; `LLMProvider` protocol `structured(schema: type[T], *, system:str, user:str, max_tokens:int|None=None) -> LLMResult`, `capabilities() -> Capabilities(structured_outputs:bool, max_context:int)`; `MockProvider`; `OpenAICompatibleProvider`; `build_provider(settings, config_row=None) -> LLMProvider`; `LLMClient(provider, budget: Budget)` with `.structured(...)` raising `BudgetExceeded` and `.usage`.

- [ ] **Step 1: Failing tests** — (a) mock returns schema-valid data for `TestDesignOutput` in two runs with identical seed; (b) client stops after `max_llm_calls`; (c) OpenAI-compatible adapter retries `429` then succeeds using a fake transport (no network); (d) an invalid provider name raises `ConfigurationError`.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** protocol, `Usage`, budget accounting, exponential backoff with jitter (base 0.2 s, cap 8 s), timeouts, `has_key` detection (no key exposure), and the mock dispatcher keyed by schema class name.
- [ ] **Step 4: Pass tests.** No network in unit tests.
- [ ] **Step 5: Commit.**

---

### Task 4: Workflow engine with checkpoints, budgets, pause/resume/cancel, approval

**Files:**
- Create: `backend/app/workflow/engine.py`, `backend/app/workflow/nodes.py` (registry only), `backend/tests/test_workflow_engine.py`

**Interfaces:**
- Produces: `WorkflowContext(session, run, project, settings, llm, state, driver_factory)`, `Node` protocol (`name`, `run(ctx) -> dict`), `NODE_ORDER`, `start_run(session, project, *, auto_approve=False, selection=None, actor="api") -> WorkflowRun`, `advance(run_id)` (safe to call when paused/complete), `pause(run_id)`, `resume(run_id)`, `cancel(run_id)`, `approve(run_id, decisions, actor)`.
- Checkpoint contract: `run.state` always contains `node_outputs: dict[str, dict]`, `pending_approval: dict | None`, `budget: dict`.

- [ ] **Step 1: Failing tests** — (a) a two-node fake graph records `NodeRun` rows and finishes; (b) stop at approval node ⇒ `awaiting_approval` and downstream nodes absent; approval resumes and completes; (c) `cancel` before next node ⇒ `cancelled`, no further rows; (d) resume after simulated crash continues from the checkpoint without re-running completed nodes; (e) exceeding `max_llm_calls` pauses with `paused_reason="budget"`.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** the loop with one transaction per node, status guards (`queued|running|paused|awaiting_approval|completed|failed|cancelled`), and idempotent `advance` (a second call on a completed run is a no-op).
- [ ] **Step 4: Pass tests.**
- [ ] **Step 5: Commit.**

---

### Task 5: Playwright driver, fake Android driver, contract tests

**Files:**
- Create: `backend/app/execution/drivers.py`, `backend/app/execution/playwright_driver.py`, `backend/tests/test_driver_contract.py`, `backend/tests/conftest.py`

**Interfaces:**
- Produces: `DeviceDriver` protocol — `launch(app_ref:str)`, `goto(url:str)`, `hierarchy() -> UiNode`, `screenshot(path:Path) -> Path`, `tap(test_id:str)`, `type(test_id:str, text:str)`, `swipe(direction:str)`, `back()`, `wait_for(test_id:str, timeout_ms:int)`, `text(test_id:str) -> str`, `visible(test_id:str) -> bool`, `console_errors() -> list[str]`, `logs() -> list[str]`, `close()`. `PlaywrightWebDriver(base_url)`, `FakeAndroidDriver(app_graph)`, `AppiumAndroidDriver(capabilities)`.
- Fixture: `live_server` serves `demo-app/` on an ephemeral port.

- [ ] **Step 1: Failing contract test** (parametrized driver) — launch, navigate to login, type email/password, tap submit, assert visible dashboard text and a captured screenshot file exists; `close()` leaves no processes.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** Playwright driver (sync API, explicit waits only, `data-testid`, console capture) and fake driver over a fixture graph; Appium adapter implements the protocol with `find_element(AppiumBy.ACCESSIBILITY_ID)` and guarded imports.
- [ ] **Step 4: Pass contract tests for Playwright + fake.**
- [ ] **Step 5: Commit.**

---

### Task 6: Real crawler producing a screen map

**Files:**
- Create: `backend/app/execution/crawler.py`, `backend/tests/test_crawler.py`
- Modify: `backend/app/models.py` (no change expected), `backend/app/api/` (added later)

**Interfaces:**
- Produces: `ExplorationResult(screens: list[ScreenData], transitions: list[Transition], visited: int, depth: int, truncated: bool)`; `crawl(driver, base_url, *, max_steps:int, max_depth:int) -> ExplorationResult`; `ScreenData(path, title, signature, elements: list[ElementInfo], screenshot_path)`; `ElementInfo(role, name, test_id, tag)`.

- [ ] **Step 1: Failing test** — crawl the demo app with `max_steps=6`: finds login + catalog, emits transitions, dedupes `/catalog.html` visited twice (via product page), sets `truncated` when budget hit, and terminates on a self-loop fixture page.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** bounded BFS following same-origin `href`s only; never clicks mutating controls; screenshot per unique screen; signature = sha1 of normalized `(title, sorted element names)`.
- [ ] **Step 4: Pass tests.**
- [ ] **Step 5: Commit.**

---

### Task 7: Requirements, test design, edge cases, and risk agents

**Files:**
- Create: `backend/app/agents/requirements.py`, `backend/app/agents/design.py`, `backend/app/agents/edge_cases.py`, `backend/app/agents/risk.py`, `backend/app/agents/schemas.py`, `backend/tests/test_agents_analysis.py`

**Interfaces:**
- Produces (all Pydantic outputs with `schema_version`, `assumptions`):
  - `RequirementsOutput(requirements: list[RequirementDraft], traceability: list[Link], ambiguities: list[str])`
  - `TestDesignOutput(tests: list[TestDraft])`; `TestDraft(key, title, description, requirement_keys, feature, category, technique, priority, risk_level, preconditions, test_data, steps: list[StepDraft(action,target,value,expected)], expected_final, automation_feasible, device_requirements, assumptions)`; `StepDraft.action` ∈ DSL allowlist.
  - `EdgeCasesOutput(edge_cases: list[EdgeCaseDraft(..., risk_score)])`
  - `RiskOutput(ranking: list[RankedItem(ref, score, rationale)], release_gate: dict)`
  - `run_requirements(ctx)`, `run_design(ctx)`, `run_edge_cases(ctx)`, `run_risk(ctx)` each persist rows and return `{"count": n}`.
- Mock rules must emit executable steps for demo features and cover D1/D2/D3/D4/D5 candidate assertions; tests assert boundaries (7/8-char password), not implementation trivia.

- [ ] **Step 1: Failing tests** — seeded requirements produce ≥12 tests with unique keys; every automated test's targets exist in the crawled screen map; edge cases include rotation, offline, emoji, empty coupon; risk ordering puts checkout above cosmetic; ambiguous lockout requirement is flagged, never invented as a requirement.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** agents calling `ctx.llm.structured` only; persistence + dedupe by key.
- [ ] **Step 4: Pass tests.**
- [ ] **Step 5: Commit.**

---

### Task 8: Automation compiler, DSL executor, evidence, retries

**Files:**
- Create: `backend/app/execution/dsl.py`, `backend/app/execution/runner.py`, `backend/app/agents/automation.py`, `backend/tests/test_dsl.py`, `backend/tests/test_execution.py`

**Interfaces:**
- Produces: `ALLOWED_ACTIONS: frozenset[str]`; `compile_steps(steps) -> list[Action]` raising `UnsafeActionError`; `execute_test(driver, actions, *, evidence_dir, timeout_s) -> ExecutionOutcome(status, steps, duration_ms, console_errors, screenshot_paths)`; `run_suite(session, run, project, driver, *, selection) -> None` creating `TestResult` per attempt and `StepResult` per step; `AutomationOutput(program: list[Action], pytest_snippet: str)`.

- [ ] **Step 1: Failing tests** — unknown action rejected; assertion mismatch ⇒ `failed` with step evidence; locator timeout ⇒ `failed` + `locator_issue`; retry records attempts 1..2 independently and never rewrites attempt 1 evidence; rejected/automation-less tests are `skipped` with a reason; scheduled count snapshotted.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** executor with explicit waits, per-step timeout, failure screenshot, console dump; retry policy from settings; pytest snippet generation as text only.
- [ ] **Step 4: Pass tests** (fake driver) and one Playwright integration run against the demo app.
- [ ] **Step 5: Commit.**

---

### Task 9: Failure investigation, bug reports, adjudication, metrics

**Files:**
- Create: `backend/app/agents/investigation.py`, `backend/app/agents/bugs.py`, `backend/app/agents/quality.py`, `backend/app/metrics/engine.py`, `backend/tests/test_metrics.py`, `backend/tests/test_investigation.py`

**Interfaces:**
- Produces: `classify(evidence) -> FailureAssessment(category: FailureCategory, confidence: str, root_cause: str, alternatives: list[str])`; `create_defects(session, run) -> int` (dedupe by `(project, feature, signature)`); `compute_metrics(session, project_id, execution_id=None) -> dict` with keys `pass_rate, first_attempt_pass_rate, completion_rate, requirements_coverage, requirements_execution_coverage, automation_coverage, screen_coverage, flake_rate, recall, precision, counts, severity_distribution, avg_duration_ms, tokens`; `release_readiness(metrics, open_critical) -> {"status": ready|at_risk|not_ready, "reasons": [...]}`.

- [ ] **Step 1: Failing metric tests** — empty dataset ⇒ all rates `None`; all blocked ⇒ pass rate `None`, blocked count 3; retry pass ⇒ first-attempt rate 0/1, flake rate 100%, final pass; duplicate results collapse; coverage denominators; precision only over adjudicated; recall only with ground truth; critical open defect ⇒ `not_ready` despite 100% pass rate.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** pure functions + queries; investigation heuristics (missing locator ⇒ `locator_issue`; expected-text mismatch on loaded page ⇒ `suspected_app_defect`; console error ⇒ app defect with evidence; timeout ⇒ environment/flaky by retry outcome).
- [ ] **Step 4: Pass tests.**
- [ ] **Step 5: Commit.**

---

### Task 10: API surface, background execution, SSE, and settings

**Files:**
- Create: `backend/app/api/{projects,requirements,tests,edge_cases,workflow,runs,defects,metrics,settings,demo}.py`, `backend/app/schemas.py`, `backend/app/deps.py`, `backend/tests/test_api.py`

**Interfaces:**
- Produces: REST under `/api/v1` per spec §5; `POST /workflows` returns 202 `{id,status}` and runs in a daemon thread with its own session; `GET /workflows/{id}/events` streams `text/event-stream`; `PATCH /defects/{id}` accepts `{"adjudication": "confirmed|rejected|duplicate"}`; `GET /tests/{id}/code` returns `text/plain` snippet; provider settings expose `has_key` only.
- Error shape: `{"error": {"code": str, "message": str, "request_id": str}}`.

- [ ] **Step 1: Failing API tests** — health, project CRUD, seed endpoint, workflow start→approve→complete with MockProvider + fake driver, run results with evidence paths, defect adjudication changes precision, settings never leak keys, second `POST /workflows` while one runs returns 409.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** routers, dependency injection, background runner with `check_same_thread=False`, request IDs, structured logs, static mounts for `/demo` and `/evidence`.
- [ ] **Step 4: Pass tests.** `GET /openapi.json` contains all tags.
- [ ] **Step 5: Commit.**

---

### Task 11: Dashboard shell, design system, and Overview

**Files:**
- Create: `frontend/src/api/client.ts`, `frontend/src/lib/format.ts`, `frontend/src/components/ui/*`, `frontend/src/components/layout/*`, `frontend/src/pages/Overview.tsx`, `frontend/src/App.tsx`, `frontend/src/main.tsx`, `frontend/src/index.css`, `frontend/src/lib/format.test.ts`

**Interfaces:**
- Consumes: `/api/v1/metrics/overview`, `/api/v1/runs?limit=5`, `/api/v1/defects?status=open`.
- Produces: typed `api.get/post/patch`; `<Metric value={number|null} />` rendering `—` with tooltip when `null`; theme toggle persisted in `localStorage`; nav shell with the nine routes.

- [ ] **Step 1: Failing Vitest** — `fmtRate(null) === "—"`, `fmtRate(0) === "0.0%"`, `fmtRate(0.5) === "50.0%"`.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** tokens (light/dark), accessible primitives (button, card, badge, table, tabs, dialog, select, skeleton, empty state), Overview cards + pass-rate trend + severity chart + release readiness banner.
- [ ] **Step 4: `npm run build` and `npm test` pass.**
- [ ] **Step 5: Commit.**

---

### Task 12: Projects, Explorer, Requirements, Tests

**Files:**
- Create: `frontend/src/pages/{Projects,ProjectDetail,Explorer,Requirements,Tests}.tsx`, related components under `frontend/src/components/`
- Test: `frontend/src/pages/Tests.test.tsx` (filters/status mapping)

- [ ] **Step 1: Failing test** — filter by review status + risk; approving a test issues `PATCH` and invalidates the list query.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** project create/edit/archive; Explorer screen gallery + element table + navigation graph (SVG) + evidence links; Requirements traceability matrix; Tests table with search/filters, detail drawer (steps, assumptions, code snippet), approve/reject/execute, CSV/JSON/Markdown export.
- [ ] **Step 4: Build + tests pass.**
- [ ] **Step 5: Commit.**

---

### Task 13: Edge Cases, Runs, Defects, Settings

**Files:**
- Create: `frontend/src/pages/{EdgeCases,Runs,RunDetail,Defects,Settings}.tsx`, `frontend/src/components/evidence/*`
- Test: `frontend/src/lib/status.test.ts`

- [ ] **Step 1: Failing test** — status mapping: `passed_after_retry` label, `first_attempt=false` badge, and `precision: null` renders explanatory empty state.
- [ ] **Step 2: Verify failure.**
- [ ] **Step 3: Implement** Edge Case Lab with risk sort + generate action; Runs list + detail (timeline, step table, screenshot/console viewer, retry attempts); Defects with evidence, duplicate hint, adjudication actions, export; Settings provider/model/budget/release rules with `has_key` indicators and no key input persistence.
- [ ] **Step 4: Build + tests pass.**
- [ ] **Step 5: Commit.**

---

### Task 14: End-to-end demo, Docker, CI, and documentation

**Files:**
- Create: `demo/run_demo.py` or `make demo` target wiring, `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `.github/workflows/ci.yml`, `docs/{architecture.md,metrics.md,security.md,roadmap.md,verification.md}`, `docs/adr/0001-workflow-engine.md`, full `README.md`
- Test: `backend/tests/test_demo_e2e.py` (`@pytest.mark.slow`)

- [ ] **Step 1: Failing e2e test** — seed → start with `auto_approve=True` → run completes → ≥3 seeded defects detected → metrics recall ≥ 0.6 → at least one screenshot per executed test exists.
- [ ] **Step 2: Verify failure, then implement the wiring.**
- [ ] **Step 3: Run the whole chain**; capture dashboard screenshots via Playwright MCP into `docs/images/`.
- [ ] **Step 4: Write docs** including "what is real vs simulated", metric formulas, security notes, ADR, and honest limitations.
- [ ] **Step 5: Run** `make test`, `make lint`, frontend build, and CI config lint; record outputs in `docs/verification.md`.
- [ ] **Step 6: Commit and tag `v0.1.0`.**

---

## Self-review notes

- Spec §5.6 edge cases are each pinned to Task 9 tests (zero denominators, blocked-only, retry/flake, duplicates, empty).
- Review Focus items map to Tasks 4 (idempotency), 8 (skip reasons), 6 (bounded crawl), 9 (blocked-only rates), 8 (retry evidence).
- No task requires LangGraph, Postgres deployment, paid keys, Android SDK, or a GitHub remote.
- Later tasks use only signatures defined in earlier Interfaces blocks; `DeviceDriver`, `LLMClient`, `WorkflowContext`, and metric key names are fixed above.
