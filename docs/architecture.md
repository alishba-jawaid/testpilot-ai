# Architecture

## Runtime shape

```text
Browser (React dashboard)
   │  REST + SSE (TanStack Query)
   ▼
FastAPI  ──  SQLite (SQLAlchemy 2.0)  ──  var/evidence (screenshots, logs)
   │
   ├── Workflow engine (persisted DAG, one transaction per node)
   │      └── Agents (provider-agnostic; mock by default)
   │
   ├── Execution
   │      ├── PlaywrightWebDriver  (web / mobile web, real Chromium)
   │      ├── FakeAndroidDriver    (contract-tested simulator)
   │      └── AppiumAndroidDriver  (real adapter, requires device + Appium)
   │
   └── Metrics engine (pure functions over persisted rows)
```

The API process also serves the benchmark storefront at `/demo` and evidence at `/evidence`, so a single `uvicorn` process is enough for the demo.

## Workflow engine

The engine is a small persisted state machine, not a runtime agent framework.

- **Node order:** `requirements → exploration → design → edge_cases → risk → automation → approval → execution → investigation → reporting`.
- **Checkpoint contract:** `WorkflowRun.state` always contains `node_outputs`, `pending_approval`, `approvals`, and notes. Each completed node writes its output before the next node starts.
- **One transaction per node.** A crash mid-node leaves the run resumable from the last completed node. `advance()` on a completed run is a no-op, and starting a second active run for the same project returns `409`.
- **Approval gate.** The approval node stores the pending draft tests in run state. The run stops as `awaiting_approval`; `approve()` applies decisions, appends an audit entry with the actor, clears the gate and resumes. `auto_approve` is stored on the run and surfaced in the dashboard.
- **Budgets.** `Budget` tracks calls and tokens across resumes. Exhaustion pauses the run with `paused_reason="budget: ..."` instead of failing or silently truncating.
- **Status guards.** `queued | running | paused | awaiting_approval | completed | failed | cancelled`. Pause/cancel are honoured between nodes.

Why not LangGraph? See [ADR-0001](adr/0001-workflow-engine.md).

## Data model

| Table | Purpose |
| --- | --- |
| `projects` | Target app, platform, base URL, contract metadata (e.g. `dynamic_test_ids`) |
| `requirements` | Normalised requirements with `ambiguity_flags` and `assumptions` |
| `screens` | Crawled screen map: signature, path, elements, transitions, screenshot |
| `test_cases` | Design output + review status + compiled automation DSL |
| `edge_cases` | Risk-scored hypotheses, explicitly not confirmed defects |
| `workflow_runs`, `node_runs` | Durable pipeline state and per-node timeline |
| `execution_runs` | One device run: selection, scheduled count, summary |
| `test_results`, `step_results` | One row per attempt/step with evidence paths |
| `defects` | Reports with category, confidence, adjudication, evidence |
| `benchmark_defects` | Ground truth for recall only (never shown to the AI as detection input) |
| `metric_snapshots` | Historical computed metrics |

Retries never overwrite the first attempt: each attempt is a separate `test_results` row with `attempt > 1` and `first_attempt=false`.

## Drivers

`DeviceDriver` is a protocol: navigation, text entry, taps, waits, hierarchy, screenshots, console/log capture.

- `PlaywrightWebDriver` — synchronous Playwright API, explicit waits, `data-testid` locators, console and page-error capture.
- `FakeAndroidDriver` — deterministic simulated Android device used in tests and when no device is attached.
- `AppiumAndroidDriver` — real UiAutomator2 adapter using accessibility ids and logcat; imports are guarded so the default demo does not require Appium.

Web tests declare `device_requirements=["android"]`; the suite skips them on a web driver with a recorded reason rather than producing a false defect.

## Crawler

Bounded BFS over same-origin anchors. It never clicks mutating controls. Deduplication uses a SHA-1 of `(title, sorted role:name pairs)`. The step and depth budgets produce a `truncated` flag; coverage is reported as discovered screens, not "the whole app". Screenshot filenames include the signature prefix so distinct screens at the same path keep separate evidence.

## Provider layer

- `LLMProvider` protocol with typed `structured(schema, system, user)` returning validated data plus usage.
- `MockProvider` dispatches on the Pydantic schema name and returns deterministic, input-derived output. It is demo-aware: it encodes known storefront domain rules to produce executable steps offline. This is stated in the UI and docs rather than presented as general reasoning.
- `OpenAICompatibleProvider` supports OpenAI, Gemini's OpenAI endpoint, OpenRouter, NVIDIA and Ollama, with timeouts, retries with jitter, and budget accounting.
- `LLMClient` enforces call/token budgets and never exposes credentials.

## Execution DSL

Allowlisted actions: `goto, launch_app, tap, enter_text, swipe, press_back, wait_for_element, assert_visible, assert_text, assert_text_contains, assert_matches, assert_equals, capture_screenshot, background_app, restart_app`.

Validation happens before any driver call. Generated Python is a downloadable artifact; the server never executes it.

## Failure taxonomy

`confirmed_requirement_violation`, `suspected_app_defect`, `automation_defect`, `locator_issue`, `environment_failure`, `test_data_issue`, `network_issue`, `potential_flaky_test`, `requirement_ambiguity`, `unknown`.

Classification uses captured signals only (failure summary, console errors, retry outcome). Low-confidence classifications stay `unknown` or `suspected`, and a human adjudicates before precision counts them.

## Frontend

React 19 + Vite + TypeScript + Tailwind, TanStack Query, React Router, Recharts. Nine operational pages: Overview, Projects, Project detail, Explorer, Requirements, Tests, Edge Case Lab, Executions, Defects, Settings. Null metrics render as an em dash with an explanation, never as `0` or `NaN`. Active workflows poll every two seconds.
