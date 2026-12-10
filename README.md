# TestPilot AI

**Autonomous, evidence-driven QA agent for web and mobile apps.** It explores a running app, derives requirements and tests, asks a human to approve them, executes only allowlisted steps in a real browser, captures evidence, triages failures, files defect reports, and computes every metric from persisted results.

This is a working prototype, not a product. The bundled benchmark storefront contains five deliberate defects, and the offline demo finds all five without an LLM API key.

```text
requirements ─▶ exploration ─▶ test design ─▶ edge cases ─▶ risk
      │                                                      │
      └──────────────────────────┐                           ▼
                        human approval gate ◀──── automation compiler
                                 │
                                 ▼
                    execution (Playwright / Appium adapter)
                                 │
                                 ▼
                 investigation ─▶ defects ─▶ metrics ─▶ dashboard
```

## Quickstart

Requires Python 3.13, Node 24, and macOS/Linux. No API key needed: the default provider is a deterministic, input-derived mock.

```bash
make bootstrap   # backend venv + Chromium, frontend npm install
make demo        # serve the demo store, run the whole pipeline, print metrics
make dev         # API :8000 + dashboard :5173
```

## Live demo deployment

**Recruiter URL:** `https://testpilot-ai-demo.onrender.com` *(replace this
placeholder with the service URL after deployment)*

The public demo is one Render Web Service. The Docker image builds the React
dashboard and serves it from FastAPI, so the dashboard, API, benchmark
storefront, evidence, and OpenAPI docs all use the same origin. It uses the
deterministic `mock` provider and does not require an API key.

### Deploy from Render

1. Sign in to [Render](https://render.com) and choose **New → Blueprint**.
2. Connect `alishba-jawaid/testpilot-ai` and select the `main` branch.
3. Confirm that Render detects `render.yaml` and creates the single
   `testpilot-ai-demo` Web Service on the **Free** plan.
4. Apply the Blueprint and wait for the `/healthz` deploy check to pass.
5. Open the generated `https://<service>.onrender.com` URL. The first request
   may take a little longer while the free instance wakes up.

The Blueprint sets `TESTPILOT_LLM_PROVIDER=mock`,
`TESTPILOT_SEED_DEMO=true`, an ephemeral SQLite database, and an evidence
directory under `/tmp`. If Render assigns a different service hostname than
the example, update `TESTPILOT_TARGET_ALLOWLIST` and
`TESTPILOT_CORS_ORIGINS` in the Render Environment tab to that exact hostname
and redeploy. Do not add a provider key for the recruiter demo.

Free-tier limitations are intentional: the service sleeps when idle, SQLite
data and evidence are ephemeral, and the prototype has no authentication or
RBAC. This is suitable for a portfolio walkthrough, not production customer
data.

`make demo` output on the bundled benchmark (measured, not illustrative):

```text
Workflow #2: completed  (tokens: 6016)
Tests scheduled: 13
  passed               7
  failed               5
  skipped              1
Pass rate:          58.3%
First-attempt rate: 53.8%
Recall (seeded):    100.0%
Precision:          — (requires human adjudication)

Seeded defects:
  D1 [high    ] auth                 detected
  D2 [high    ] cart                 detected
  D3 [medium  ] checkout             detected
  D4 [low     ] orders               detected
  D5 [medium  ] search               detected

Release readiness: not_ready
  - 1 open critical defect(s) block release
```

The five seeded defects are real code in `demo-app/app.js`: a password-policy bypass (7-character passwords accepted), a cart total that omits shipping, missing empty-coupon validation, US date formatting where ISO is required, and a search crash on emoji input.

## What is real vs simulated

| Area | Status |
| --- | --- |
| Web execution | **Real.** Playwright Chromium drives the bundled storefront, captures screenshots and console errors. |
| Exploration | **Real** bounded same-origin crawl with step/depth budgets. It follows links only and never clicks mutating controls. |
| Test design, edge cases, risk, automation | Real agent contracts and real persisted rows. The default `MockProvider` is **demo-aware** and deterministic; it is not a general natural-language test generator. |
| Android execution | **Adapter implemented, not executed here.** `AppiumAndroidDriver` speaks the same `DeviceDriver` protocol; this machine has no Android SDK/emulator, so Android runs use `FakeAndroidDriver` and are labelled simulated. |
| Metrics | **Real.** Pure functions over `test_results`, `defects`, `requirements`, `screens`. Zero denominators return `null`, never `0`. |
| Emulator / device farm | Simulated only. |
| Auth / multi-tenancy | Not implemented (prototype). |

## Design principles

1. **Evidence before claims.** The AI never asserts pass/fail and never invents numbers. It proposes hypotheses; execution records facts; metrics read the database.
2. **Human approval is a gate, not a suggestion.** Interactive runs pause at `awaiting_approval`. The demo uses audited `--auto-approve` (stored on the workflow run).
3. **The model does not execute code.** It emits a restricted JSON DSL. Unknown actions are rejected before execution.
4. **Honest metrics.** All-blocked means pass rate is `null`, not `0%`. Precision stays `null` until a human adjudicates reports. A critical open defect blocks release even at 100% pass rate.
5. **Provider independence.** `mock` (default), OpenAI-compatible endpoints, Gemini's OpenAI endpoint, OpenRouter, Ollama. Keys come from the environment only.

## Project layout

```text
backend/app
  ai/          provider protocol, deterministic mock, OpenAI-compatible adapter, budgets
  agents/      requirements, exploration, design, edge cases, risk, automation, investigation
  workflow/    persisted DAG engine (checkpoints, pause/resume/cancel, approval)
  execution/   Playwright driver, Appium adapter, fake Android driver, crawler, DSL, suite
  metrics/     database-derived metric engine
  api/         REST + SSE under /api/v1
demo-app/      benchmark storefront with five seeded defects + ground truth
frontend/      React 19 + TypeScript + Vite + Tailwind dashboard (nine pages)
docs/          architecture, metrics, security, verification, ADRs, screenshots
```

## API (selected)

`GET /openapi.json` is the source of truth.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/v1/demo/seed` | Idempotently create the benchmark project |
| POST | `/api/v1/workflows` | Start a run (`202`, background thread) |
| GET | `/api/v1/workflows/{id}` | Status, node timeline, pending approvals |
| GET | `/api/v1/workflows/{id}/events` | Server-sent status stream |
| POST | `/api/v1/workflows/{id}/approve` | Apply approve/reject decisions, resume |
| PATCH | `/api/v1/tests/{id}` | Approve or reject a test |
| GET | `/api/v1/projects/{id}/metrics/overview` | All metrics + trend + release readiness |
| PATCH | `/api/v1/defects/{id}` | Confirm, reject or mark duplicate |

Errors are uniform: `{"error": {"code", "message", "request_id"}}`.

## Configuration

Copy `.env.example` to `.env` if you want to override defaults. Never commit keys.

```bash
TESTPILOT_LLM_PROVIDER=mock          # mock | openai | openai_compatible | gemini | openrouter | ollama
TESTPILOT_OPENAI_API_KEY=...         # read from env, never stored in responses or the repo
TESTPILOT_TARGET_ALLOWLIST=localhost,127.0.0.1,::1
TESTPILOT_PROVIDER_ALLOWED_HOSTS=    # required hosts for custom OpenAI-compatible endpoints
TESTPILOT_MAX_LLM_CALLS=80
TESTPILOT_MAX_TOKENS=150000
```

Provider settings can be edited in the dashboard; the API returns only `has_key: true|false`.
For safety, project target hosts must be present in `TESTPILOT_TARGET_ALLOWLIST`.
Built-in provider URLs are restricted to their official hosts; custom
OpenAI-compatible hosts must be explicitly listed in
`TESTPILOT_PROVIDER_ALLOWED_HOSTS`. Authentication/RBAC is not included, so
do not expose the API directly to an untrusted network.

## Verification

```bash
cd backend && .venv/bin/ruff check app tests && .venv/bin/pytest
cd frontend && npm run build && npm test -- --run
docker compose config
```

See `docs/verification.md` for recorded outputs on this machine, including the real-browser end-to-end test and the dashboard smoke test.

## Limitations

- The mock provider is demo-aware by design; swapping in a real model is supported but not benchmarked here.
- Android is contract-tested with a simulated driver, not a real device.
- SQLite + `create_all` for development; an Alembic baseline exists for migrations.
- No authentication, RBAC, or secret vault.
- Crawl coverage is bounded by same-origin links reachable without mutating actions; dynamic post-action screens are declared from the app contract (`dynamic_test_ids`) rather than guessed.

More: [architecture](docs/architecture.md) · [metrics](docs/metrics.md) · [security](docs/security.md) · [verification](docs/verification.md) · [roadmap](docs/roadmap.md) · [ADR-0001](docs/adr/0001-workflow-engine.md)
