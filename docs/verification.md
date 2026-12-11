# Verification record

This document records the checks run against the local deployment branch. Run
the commands again after changing dependencies or configuration; the output is
environment-specific and is not a substitute for CI.

## Environment

- macOS on Apple Silicon
- Python 3.13
- Node 24
- Docker 28
- Chromium installed through Playwright
- No Android SDK, emulator, Appium server, or external LLM key required

## Backend

```bash
cd backend
.venv/bin/ruff check app tests
# All checks passed!

.venv/bin/pytest -q
# 65 passed, 1 warning
```

The warning is the upstream Starlette/httpx deprecation warning emitted by
`fastapi.testclient`; it does not affect the result.

The suite includes:

- API contract and OpenAPI checks
- provider budget/retry tests with an in-memory HTTP transport
- workflow checkpoint, approval, cancellation, resume, and budget tests
- real Playwright browser-driver and bounded crawler tests
- DSL safety, evidence, retry, and skip-reason tests
- database-derived metric edge cases
- a real-browser demo E2E test that detects at least three seeded defects

## Frontend

```bash
cd frontend
npm run build
# ✓ built in approximately 5s

npm test -- --run
# Test Files  3 passed (3)
# Tests       16 passed (16)
```

The build currently emits a non-failing Vite warning about the main bundle
being larger than 500 kB. Code splitting is tracked in the roadmap.

## Repository checks

```bash
make test
# backend: 65 passed
# frontend: 16 passed

make lint
# All checks passed!

docker compose config -q
# exit code 0
```

## Demo verification

```bash
make demo
```

The deterministic offline benchmark completed with:

- 13 scheduled tests
- 7 passed, 5 failed, 1 skipped
- 58.3% final pass rate
- 53.8% first-attempt pass rate
- 100.0% seeded-defect recall
- precision shown as `—` until reports are adjudicated
- release readiness `not_ready` because an open critical defect blocks release

The demo found all five seeded defects in `demo-app/ground-truth.json`.

## Dashboard smoke test

With the API and Vite dev server running, Playwright loaded:

- `/`
- `/projects`
- `/projects/1`
- `/projects/1/explorer`
- `/projects/1/requirements`
- `/projects/1/tests`
- `/projects/1/edge-cases`
- `/projects/1/executions`
- `/projects/1/defects`
- `/settings`

All routes rendered successfully and the final pass reported zero browser
console errors.

## Single-service deployment verification

The production image was verified locally with:

```bash
./scripts/test-container.sh
# container contract passed

./scripts/test-production-smoke.sh
# production browser smoke passed
```

The contract builds the root multi-stage image, starts it with
`TESTPILOT_SEED_DEMO=true`, and checks `/healthz`, `/`, `/openapi.json`,
`/demo/`, and `/api/v1/projects` on the same origin. The browser smoke also
refreshes a dashboard deep link, checks the compiled bundle for same-origin
`/api/v1` and `/evidence/` paths, and confirms the seeded project is visible.

Render deployment checklist:

- Blueprint: `render.yaml`
- Service: one free Docker Web Service
- Health check: `/healthz`
- Provider: deterministic `mock`, no API key
- Storage: ephemeral SQLite and evidence under `/tmp`
- Public URL: <https://testpilot-ai-x1pp.onrender.com/>
- Live checks: health, dashboard, deep-link refresh, storefront, OpenAPI,
  seeded project API, and browser smoke passed on 2026-12-11.

