# TestPilot AI — Prototype Design (v0.1)

**Date:** 2026-12-10
**Status:** Draft for approval
**Author:** engineering session (with human partner)
**Location:** `~/projects/testpilot-ai`

## 1. Intent and why

TestPilot AI is a portfolio-grade, evidence-driven mobile QA platform. It accepts an
application plus requirements, then runs a supervised agent pipeline that produces test
cases, edge cases, executable automation, real execution evidence, failure triage, bug
reports, and deterministic quality metrics.

The audience is hiring managers for QA Engineer, SDET, and AI Automation Engineer roles.
They will spend at most a few minutes on the repo. Therefore the prototype must:

1. **Run without paid services.** Clone → `make dev` → working system with a mock LLM provider.
2. **Show real execution.** Every pass/fail on screen must come from a tool that actually ran,
   with a screenshot and logs attached.
3. **Show the AI is constrained, not decorative.** Agents produce validated JSON; a deterministic
   engine computes metrics; an allowlisted executor performs actions; humans approve gates.
4. **Be honest about limits.** The Android path is implemented but not executed on the author's
   machine (no SDK/emulator); the UI labels simulated paths explicitly.

Non-negotiable principle: **AI proposes, tools dispose.** No metric is ever written by an LLM.

## 2. Goals, non-goals, anti-goals

### Goals (v0.1)
- End-to-end workflow: requirements → exploration → test design → edge cases → risk → approval →
  automation → execution → failure investigation → bug reports → quality analysis.
- Real browser execution against a bundled demo application with **seeded defects**, so
  detection recall and report precision are measurable.
- Provider-independent LLM layer (mock default; OpenAI-compatible, Gemini, Ollama adapters).
- Deterministic metrics engine with unit-tested edge cases.
- Dashboard covering overview, projects, explorer, requirements, test cases, edge cases,
  executions, defects, settings; dark/light; responsive.
- Workflow persistence, pause/resume/cancel, checkpoints, approval gates, budgets, retries.
- Docker Compose, CI, OpenAPI docs, ADRs, screenshots.

### Non-goals (v0.1)
- Multi-tenant auth, RBAC, SSO.
- Real Android emulator execution on the author's machine; Appium is implemented behind the
  driver interface and covered by contract tests, but the demo runs on Playwright + FakeAndroid.
- iOS, Flutter, React Native, device farms, cloud providers.
- Production deployment hardening (TLS, horizontal scale, Postgres tuning). Postgres support is
  configuration-only and smoke-tested via SQLAlchemy dialect, not deployed.
- LLM fine-tuning, embeddings/RAG, vector search.

### Anti-goals (the project fails even if it "works" if…)
- Any dashboard number that cannot be traced to a persisted execution result.
- An "AI testing" demo where the model asserts pass/fail.
- Generated scripts executed unreviewed against arbitrary targets.
- Hidden limitations: docs must state what is simulated and why.

## 3. Constraints discovered

| Constraint | Consequence |
|---|---|
| macOS arm64, 248 GB free | Browser + SQLite fine; emulator heavy but possible later |
| No Android SDK, `adb`, Appium, AVD | Android execution cannot be verified here → adapter + fake driver |
| No LLM API keys in env | Mock provider is the default path; real keys optional |
| Python 3.13, Node 24, Docker 28, Java 21 | Modern-only dependency pins |
| Single session build | Vertical slice with strict scope; no speculative modules |

## 4. Approaches considered

**A. Web-first, Android-ready (chosen).** Playwright drives the real demo app today; the same
agent pipeline and step DSL drive an Appium adapter behind one `DeviceDriver` protocol, tested
against a fake device. Recruiters can run everything immediately. Android remains a real,
documented adapter rather than a promise.

**B. Real Android first.** Install SDK + arm64 emulator + Appium (~1 h, ~6 GB), demo on a sample
APK. Most authentic, but fragile to demo, slow to set up, and blocked in restricted environments.
Would consume the session before the dashboard exists.

**C. Simulation-only.** Fake device everywhere, seeded defects for metrics. Fast and reliable but
loses the "this really drove a browser" evidence that differentiates the project.

**Decision: A, with C's seeded-benchmark fixture.** The demo app is real, the browser execution is
real, and the Android driver is real code with fake-backed tests.

## 5. Architecture

```
┌──────────────── React dashboard (Vite, TS, Tailwind, TanStack Query, Recharts) ────────────────┐
│ Overview · Projects · Explorer · Requirements · Tests · Edge Cases · Runs · Defects · Settings │
└───────────────────────────────────────────┬────────────────────────────────────────────────────┘
                                            │ REST /api/v1 (+ SSE run events)
┌───────────────────────────────────────────▼────────────────────────────────────────────────────┐
│ FastAPI                                                                                        │
│  Routers · Pydantic schemas · SQLAlchemy 2.0 · Alembic · structlog · OpenAPI                   │
│                                                                                                │
│  WorkflowGraph (persisted DAG runner)                                                          │
│    nodes: requirements → explore → design → edges → risk → approval* → automate → execute      │
│           → investigate† → report† → quality                                                   │
│    * human gate   † conditional on failures                                                    │
│                                                                                                │
│  Agents (typed in/out, JSON-schema validated)   LLM layer                                      │
│    RequirementsAnalyst   Explorer               Provider protocol:                             │
│    TestDesigner          EdgeCaseHunter           MockProvider (default, seeded)               │
│    RiskRanker            AutomationSmith          OpenAICompatible / Gemini / Ollama           │
│    ExecutionAgent        FailureInvestigator      timeouts · backoff · budget · usage          │
│    BugReporter           QualityAnalyst                                                        │
│                                                                                                │
│  Execution                Evidence                Metrics (pure functions, DB-derived)         │
│    DeviceDriver protocol   screenshots,          pass rate · first-attempt · coverage ·        │
│      PlaywrightWebDriver   hierarchy, logcat,     flake rate · recall/precision · trends       │
│      FakeAndroidDriver     step results                                                       │
│      AppiumAndroidDriver                                                                    │
└───────────────────────────────────────────┬────────────────────────────────────────────────────┘
                                            │
                       SQLite (var/testpilot.db) · var/evidence/ · demo-app/ (static)
```

### 5.1 Data model (SQLAlchemy)

- `Project` — name, slug, platform, package_name, app_version, target_url, config JSON, archived.
- `Requirement` — project_id, key (`REQ-001`), title, story, acceptance_criteria[], type
  (functional/non-functional), risk (low/med/high/critical), status, ambiguity_flags[], assumptions[].
- `Screen` — project_id, signature (hash), title, activity, hierarchy JSON, screenshot_path,
  visit_count, depth, transitions[].
- `TestCase` — project_id, key, title, description, requirement_ids[], feature, category,
  technique, priority, risk_level, preconditions[], test_data JSON, steps[] (step/expected),
  expected_final, automation_feasible, device_requirements[], assumptions[], review_status
  (draft/approved/rejected), evidence_requirements[].
- `EdgeCase` — project_id, key, title, category, risk, rationale, impact, probability,
  proposed_test, automation_feasible, requirement_ids[], assumptions[], status, risk_score.
- `WorkflowRun` — project_id, status (queued/running/paused/awaiting_approval/completed/failed/
  cancelled), current_node, state JSON (checkpoint), budget JSON, started/finished, error.
- `NodeRun` — workflow_id, node, attempt, status, input/output JSON, tokens, duration, error.
- `ExecutionRun` — project_id, workflow_id, device JSON, app_version, selection JSON
  (`{"mode": "all_approved"}` or explicit test IDs), status, started/finished, summary JSON.
- `TestResult` — execution_id, test_case_id, attempt, status (passed/failed/blocked/skipped/error/
  not_run), duration_ms, failure_category, failure_summary, evidence JSON, first_attempt BOOL.
- `StepResult` — test_result_id, index, action, status, expected, actual, screenshot_path, log.
- `Defect` — project_id, key, summary, description, severity, priority, environment JSON,
  steps[], expected, actual, reproducibility, evidence[], test_case_id, requirement_ids[],
  root_cause, confidence, next_action, status (open/triaged/closed),
  adjudication (pending/confirmed/rejected/duplicate), duplicate_of.
- `MetricSnapshot` — project_id, execution_id, computed_at, metrics JSON (immutable record).
- `ProviderConfig` — name, kind, base_url, model, temperature, max_tokens, enabled, is_default,
  budget JSON. **No key column**; keys resolve from env at call time.
- `BenchmarkDefect` — demo-app ground truth: key, feature, severity, detection_signal.

### 5.2 Workflow engine

A small, typed, persisted DAG runner (`WorkflowGraph`) with a LangGraph-compatible node contract:

```python
class Node(Protocol):
    name: str
    def run(self, ctx: WorkflowContext) -> NodeResult: ...
```

Why not LangGraph itself in v0.1: the prototype must persist checkpoints in our own schema,
resume after process death, pause indefinitely at a human gate, and be unit-testable without an
LLM. That is ~200 lines of explicit state machine, versus a framework whose persistence layer we
would have to replace anyway. The graph definition and node I/O are shaped so a LangGraph adapter
can wrap the same nodes later; this is recorded as an ADR with the trade-off.

Guarantees:
- Every node transition writes a checkpoint (`WorkflowRun.state`) in the same transaction as its
  `NodeRun` output.
- `pause`, `resume`, `cancel` are API actions; cancel stops at the next node boundary.
- Approval nodes create an `approval` checkpoint; no downstream node runs until a decision exists.
- `make demo` runs with an explicit `--auto-approve` flag recorded in the run audit trail. Gates are
  never silently bypassed: the decision is persisted as `{"actor": "demo-script", "scope": "all"}`
  and the UI labels the run "auto-approved (demo)". Interactive runs always stop at the gate.
- Budgets (`max_llm_calls`, `max_tokens`, `max_exploration_steps`, `max_retries`) are enforced in
  the context before each node and LLM call; exceeding them pauses with a reason.
- Node retries use bounded exponential backoff for transient provider/driver errors only.

### 5.3 Agent contracts

Every agent: Pydantic input → Pydantic output, `schema_version`, `assumptions[]`, `confidence`
where relevant. LLM-backed agents call `llm.structured(schema, system, user)`; the mock provider
produces deterministic, rule-derived output from the screen map/requirements so the pipeline runs
offline. Failure of validation → bounded retry with the validation error appended → node error.

The mock provider is not a stub that returns canned JSON for one demo. It derives outputs from
inputs (e.g., requirements text → boundary cases; screen map → navigation tests), so changing the
demo app or requirements changes the generated tests. This keeps tests meaningful offline.

Its rules are aware of the benchmark storefront's feature vocabulary (login, cart, checkout) because
offline defect detection requires domain rules — it is a **demo-aware but input-derived** generator,
not a general natural-language test engine, and it makes no such claim. Recall target: reliably
detect **at least 3 of 5** seeded defects via deterministic assertions, with recall and precision
reported honestly rather than tuned to 100%.

### 5.4 Execution and evidence

`DeviceDriver` protocol (sync, small): `launch`, `hierarchy`, `screenshot`, `tap`, `type`,
`swipe`, `back`, `wait_for`, `background`, `restart`, `logs`, `close`.

- `PlaywrightWebDriver` — real Chromium, accessibility-tree mapping to a normalized node tree,
  screenshots to `var/evidence/`.
- `FakeAndroidDriver` — deterministic state machine over a fixture app graph; supports rotation,
  background/foreground, permission denial, offline; used by tests and "Android (simulated)" runs.
- `AppiumAndroidDriver` — real Appium/UiAutomator2 calls (`find_element` by accessibility id /
  resource-id, actions, logcat via adb). Marked `requires: [adb, appium, device]`; not executed in
  the default demo.

**Exploration.** The crawler is real: it drives Chromium against `/demo`, captures an
accessibility snapshot and screenshot per screen, normalizes a UI signature, records transitions,
and dedupes states. It is bounded by `max_exploration_steps` and depth. The MockProvider consumes
this crawl (real screens and elements) rather than a fixture map. Because the crawler needs the
driver, the driver and demo app are built before the analysis agents.

Step DSL (allowlisted): `launch_app`, `find_element`, `tap`, `enter_text`, `swipe`, `press_back`,
`wait_for_element`, `assert_visible`, `assert_text`, `assert_equals`, `capture_screenshot`,
`background_app`, `restart_app`. Unknown actions are rejected before execution. Destructive
actions (purchase, delete account, external send) require an explicit approval flag on the run.

Each approved test stores its DSL program in `TestCase.automation` (JSON). AutomationSmith also
emits a readable Pytest snippet rendered on demand at `GET /api/v1/tests/{id}/code`; the snippet is
never persisted, never executed by the server, and is labeled "generated artifact, review before
use."

Execution rules:
- One browser/device session per run, closed in `finally`.
- Per-step timeout and per-test timeout; retries recorded as separate `TestResult.attempt` rows.
- Original failure evidence is never overwritten; a retry pass sets `first_attempt=False` and
  marks the test a flake candidate.
- Screenshots captured on failure and at assertion steps; console/logcat captured per test.

### 5.5 Failure investigation

Deterministic signals first: step status, expected/actual, HTTP/console errors, missing locator,
timeout, retry outcome, environment health. Heuristics map signals to a category with a confidence
band; the LLM may add a narrative but cannot change the category or invent evidence. The taxonomy is
fixed (enum, seeded into docs and UI filters):

1. `suspected_app_defect`
2. `confirmed_requirement_violation`
3. `automation_defect`
4. `locator_issue`
5. `environment_failure`
6. `test_data_issue`
7. `network_issue`
8. `potential_flaky_test`
9. `requirement_ambiguity`
10. `unknown`

A bounded reproduction attempt is allowed only for `suspected_app_defect` with confidence ≥ medium
and is budget- and retry-capped.

### 5.6 Metrics engine

Pure functions over query results, with formula docstrings and tests:

- `pass_rate = passed / (passed + failed)`; denominator shown; `None` when 0; blocked/skipped/
  error/not_run reported separately.
- `first_attempt_pass_rate = first-attempt passes / completed first attempts`.
- `completion_rate = terminal results / scheduled`; terminal = passed, failed, blocked, skipped,
  error (documented). `scheduled` is the number of tests the run's selection resolved to at start,
  persisted on the run, so later test edits cannot move the denominator.
- `requirements_coverage = requirements with ≥1 approved test / requirements`.
- `requirements_execution_coverage = requirements with ≥1 executed test / requirements`.
- `automation_coverage = approved automated / approved tests`.
- `screen_coverage = visited screens / known screens`; when total unknown, report discovered
  count + depth instead (never claim 100%).
- `flake_rate = inconsistent outcomes / tests with ≥2 comparable attempts × 100`.
- `recall = seeded defects detected / seeded defect count` (only with ground truth).
- `precision = confirmed valid defects / adjudicated unique reports`, where "adjudicated" means a
  human set `adjudication` to confirmed/rejected (duplicates collapse into the original). Reports
  that remain `pending` are excluded and counted separately; when nothing is adjudicated the metric
  is `None` with an explanatory empty state, never a fabricated number.
- Plus duration, token, agent-time, severity distribution, trends, edge-case funnel.
- Release readiness: configurable rules; a critical open defect always blocks "ready", regardless
  of pass rate (tested).
- Duplicate results collapse by (test_case, attempt) before aggregation.

### 5.7 Provider layer

`LLMProvider.complete(...)` + `structured(schema, ...)` returning `LLMResult{data, usage, model,
latency_ms}`. Implementations: `MockProvider`, `OpenAICompatibleProvider` (covers OpenAI, NVIDIA,
OpenRouter, local OpenAI-compatible), `GeminiProvider`, `OllamaProvider`. Cross-cutting:
per-call timeout, exponential backoff with jitter on 429/5xx, rate-limit accounting, token/cost
budget, response-schema validation, fallback provider chain, capability detection (structured
output support, max context) with graceful degradation.

Keys: `TESTPILOT_OPENAI_API_KEY`, `TESTPILOT_GEMINI_API_KEY`, `TESTPILOT_OPENROUTER_API_KEY`,
`TESTPILOT_OLLAMA_HOST`, etc. The API exposes only `has_key: bool`.

### 5.8 Demo app and benchmark

`demo-app/` is a small storefront (login → catalog → product → cart → checkout → orders) built as
static HTML/JS served at `/demo`. It contains **five seeded defects** (e.g., password length
accepted below requirement, shipping excluded from total, empty coupon accepted, order date
misformatted, emoji in search throws). `demo-app/ground-truth.json` is served at a non-linked path
and defines the benchmark set for recall/precision. The requirements for the demo project are
seeded in `seed.py`, including deliberate ambiguities (lockout policy, session persistence) so the
Requirements Analyst has something real to flag.

### 5.9 Frontend

- React 19 + TypeScript + Vite; Tailwind with a token-based design system; local accessible
  components (button, card, badge, table, tabs, dialog, select, toast, skeleton) in the Linear/GitHub
  spirit without copying branding. Radix primitives where behavior is complex.
- TanStack Query for server state, React Router for routes, Recharts for trends.
- Pages: Overview, Projects, Explorer (screen map + element inspector + exploration evidence),
  Requirements (traceability matrix), Tests (filter/search/edit/approve/reject/export/execute),
  Edge Case Lab, Executions (run timeline, step evidence viewer, screenshots), Defects (report
  detail, duplicate hint, export), Settings (provider/model, budgets, release rules).
- Every empty/error/loading state designed; no fabricated data; dark and light themes.

### 5.10 Security and safety

- No secrets in repo or DB; `.env.example` only; startup fails closed on obviously unsafe settings.
- Uploaded APKs: size/type limits, hashed filename, stored under `var/uploads/`, never executed.
- All filesystem paths derived server-side; evidence served read-only from one root.
- Action allowlist; destructive operations require approval; no shell execution from generated code.
- Generated Python scripts are shown/downloadable but never executed by the server.
- CORS restricted to configured origins; request IDs + structured logs; error responses omit internals.
- Dependency scanning (pip-audit/npm audit) in CI, non-blocking advisory job.

### 5.11 Observability

structlog JSON logs with request/run/node IDs; `/healthz` and `/readyz`; per-node timings and token
usage persisted; run event stream via SSE for live UI updates (with polling fallback).

### 5.12 Testing strategy

- **Backend unit:** metrics (all documented edge cases), risk scoring, provider retry/budget with a
  fake transport, step-DSL validation, failure classifier, workflow transitions and checkpoint
  resume, duplicate collapse.
- **Backend integration:** API via `httpx.AsyncClient`, SQLite temp DB, seeded demo project,
  full workflow with MockProvider + Playwright driver against the demo app (marks `@slow`).
- **Driver contract tests:** same suite runs against PlaywrightWebDriver and FakeAndroidDriver.
- **Frontend:** Vitest for formatters/filters/status mapping; component tests for key views.
- **E2E:** Playwright Test against the built app (overview renders, run detail shows evidence).
- **Verification record:** `docs/verification.md` with commands, outputs, screenshot links.

## 6. Milestones (planned in detail after approval)

1. **M0 Skeleton & guardrails** — monorepo, config, DB, health, lint/format/type-check, CI,
   pre-commit, `.env.example`.
2. **M1 Domain & API** — models, schemas, CRUD, seed demo requirements, OpenAPI, error model.
3. **M2 Demo app, drivers, evidence plumbing** — seeded-defect storefront, `DeviceDriver` protocol,
   Playwright driver, FakeAndroid driver, Appium adapter skeleton, screenshots/console capture,
   **real crawler** + screen map.
4. **M3 Providers & workflow engine** — mock provider, OpenAI-compatible/Gemini/Ollama adapters,
   budgets/retries, checkpoint-resume, pause/cancel, approval gates, auto-approve audit.
5. **M4 Analysis agents** — requirements, test design, edge cases, risk ranking over crawled data;
   validation and deterministic mock outputs.
6. **M5 Execution** — DSL compiler, allowlisted executor, retries as separate attempts, evidence,
   driver contract tests.
7. **M6 Intelligence** — failure investigation, bug reports, duplicate hints, adjudication,
   metrics engine + release readiness rules.
8. **M7 Dashboard** — all nine pages, charts, run detail/evidence viewer, live updates, exports,
   dark/light, responsive states.
9. **M8 Hardening & delivery** — Docker Compose, docs (README, architecture, ADRs, metrics,
   security, roadmap, verification), screenshots, demo script, final end-to-end verification.

**If time runs short, the sacrifice order is:** provider breadth → docs depth → dashboard polish →
extra metrics → edge-case breadth → **never** execution evidence, workflow correctness, or metric
honesty. A smaller dashboard showing one *real* run beats nine pages of mock data.

## 7. Decisions made by the builder (correct me if wrong)

1. **Location** `~/projects/testpilot-ai`, new git repo, default branch `main`.
2. **Custom graph runner** instead of LangGraph at runtime (ADR-0001), LangGraph-shaped nodes.
3. **No auth**; documented as local-first single-user prototype.
4. **APK intake** stores and fingerprints the file; package name is user-supplied or read via
   `aapt2`/`apkanalyzer` when present. No binary manifest parser in v0.1.
5. **Demo app is a web storefront**, not a bundled Android APK, because it must run here; Android
   runs are labeled simulated and use the same DSL.
6. **SQLite default, Postgres supported by config**, no deployed Postgres.
7. **Mock provider is deterministic and input-derived**, default in CI and demo.
8. **No paid services required**; Ollama optional.
9. **Demo approval** is an explicit, audited `--auto-approve` (demo script only); interactive runs
   stop at the gate.
10. **Failure taxonomy** is the fixed ten-category enum listed in §5.5.
11. **Run selection** is explicit (`all_approved` or test IDs) and the scheduled count is snapshotted
    at run start.
12. **Report precision** requires human adjudication; pending reports are excluded and shown as
    such. No demo-time auto-adjudication.
13. **CI** ships as a workflow file with locally verified green results; no GitHub remote is assumed.
14. **Cut priority** when time is tight follows §6.

## 8. What is left to the builder

File layout inside the monorepo, component decomposition, exact heuristics/thresholds, seed data
copy, chart selection, copywriting, Docker/CI specifics, and the fine-grained task order — all
settled in the implementation plan.

## 9. Definition of done for the prototype

- `make bootstrap && make dev` starts API + UI; `make demo` seeds the benchmark project and runs the
  full workflow with an audited `--auto-approve`, producing at least **3 of 5** seeded defects
  detected and a populated dashboard.
- Precision is `None` until reports are adjudicated, and the UI explains why; recall is computed only
  against the seeded ground truth.
- Backend tests, frontend tests, lint, type-check, and build all pass locally and in CI config.
- README contains architecture, quickstart, screenshots, metric formulas, security notes, and an
  explicit "what is real vs simulated" section.
- No secret, no fabricated metric, and no unreviewed generated script execution.
