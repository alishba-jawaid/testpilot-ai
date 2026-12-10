# Live Demo Deployment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deploy TestPilot AI as one public Render service so recruiters can open a single URL and use the dashboard without local setup.

**Architecture:** Build the React/Vite dashboard in a Node 24 Docker stage, copy the resulting `dist/` into a Python 3.13 runtime image with Playwright Chromium, and serve it from FastAPI at `/`. API, demo storefront, evidence, and OpenAPI remain same-origin under the same service. Render supplies the public HTTPS URL and `$PORT`; the demo uses the deterministic mock provider and ephemeral SQLite/evidence storage.

**Tech Stack:** Docker multi-stage build, FastAPI/Starlette `StaticFiles`, React/Vite, Node 24, Python 3.13, Playwright Chromium, Render Blueprint.

**Spec:** `docs/superpowers/specs/2026-12-10-live-demo-deployment-design.md`

## Global Constraints

- One public same-origin URL must serve `/`, `/api/v1`, `/demo`, `/evidence`, `/docs`, and `/openapi.json`.
- `VITE_API_URL` in the production frontend must be `/api/v1`; no hardcoded localhost URL may ship in the production bundle.
- `TESTPILOT_LLM_PROVIDER=mock`; no provider key is required or included in Render configuration.
- The service must bind to `${PORT:-8000}` and expose `/healthz`.
- `TESTPILOT_TARGET_ALLOWLIST` and provider host validation remain enabled.
- The public deployment is a portfolio demo, not an authenticated production service.
- SQLite and local evidence are explicitly ephemeral on the free service.
- Existing local commands (`make dev`, `make demo`, `make test`) must continue to work.

## Review Focus

1. A request to `/api/v1/*` or `/demo/*` must never be swallowed by the SPA fallback — pin with same-origin route smoke tests in Task 2.
2. A deep-link refresh such as `/projects/1/tests` must return the dashboard rather than a 404 — pin with the SPA fallback test in Task 2.
3. Render's dynamic `PORT` must be honored — pin with the container startup/health test in Task 3.
4. The live demo must not require an LLM key or silently use an unsafe target host — pin with Render environment assertions in Task 4.
5. Evidence links must remain same-origin and load after frontend/backend consolidation — pin with the dashboard browser smoke test in Task 5.

---

### Task 0: Runtime configuration and demo startup contract

**Files:**
- Modify: `backend/app/config.py`
- Modify: `backend/app/main.py`
- Modify: `backend/app/seed.py`
- Test: `backend/tests/test_live_config.py`

**Interfaces:**
- Produces `Settings.port: int = 8000`, `Settings.seed_demo: bool = False`, and a runtime demo URL resolver that prefers `RENDER_EXTERNAL_URL` when `TESTPILOT_DEMO_BASE_URL` is not explicitly set.
- Produces `seed_live_demo() -> None`, idempotently seeding `demo-store` only when `seed_demo` is enabled.

- [ ] **Step 1: Write failing tests** for `Settings(seed_demo=True)`, Render URL resolution to `https://demo.onrender.com/demo/`, and idempotent startup seeding.
- [ ] **Step 2: Run `cd backend && .venv/bin/pytest tests/test_live_config.py -v`; confirm the new settings/resolver are missing.**
- [ ] **Step 3: Implement** the settings fields and lifespan startup hook. Preserve explicit `TESTPILOT_DEMO_BASE_URL`; use the Render external URL only as a fallback. Do not seed in ordinary local runs unless explicitly enabled.
- [ ] **Step 4: Run the focused tests and the existing seed/API tests; confirm they pass.**
- [ ] **Step 5: Commit** with `feat: add live demo startup configuration`.

---

### Task 1: Same-origin frontend serving with SPA fallback

**Files:**
- Create: `backend/app/web.py`
- Modify: `backend/app/main.py`
- Modify: `frontend/vite.config.ts` only if production build configuration needs a fixed base path.
- Test: `backend/tests/test_web_serving.py`

**Interfaces:**
- Produces `mount_frontend(app: FastAPI, dist_dir: Path) -> None`.
- The mount must serve static assets, return `index.html` for dashboard deep links, and leave registered API/demo/evidence routes authoritative.

- [ ] **Step 1: Write failing tests** using a temporary `dist/` containing `index.html` and an asset: `/`, `/projects/1/tests`, and `/assets/app.js` return frontend content; `/api/v1/healthz` returns JSON; `/demo/index.html` returns storefront HTML.
- [ ] **Step 2: Run the focused test and confirm the mount is absent or routes incorrectly.**
- [ ] **Step 3: Implement** a small `SPAStaticFiles`/mount helper. Register API and existing static mounts before the root frontend fallback. Do not let an unknown API path return `index.html`.
- [ ] **Step 4: Run the focused test plus `backend/tests/test_api.py`; confirm route precedence and error shapes remain correct.**
- [ ] **Step 5: Commit** with `feat: serve dashboard from FastAPI`.

---

### Task 2: Multi-stage production image

**Files:**
- Create: `Dockerfile`
- Modify: `backend/Dockerfile` or remove it only if the root image fully replaces it without breaking local Docker usage.
- Modify: `Makefile`
- Test: `backend/tests/test_container_contract.py` or a shell verification script under `scripts/`.

**Interfaces:**
- Produces a root Docker image with Node frontend build stage and Python/Playwright runtime stage.
- Runtime command must be equivalent to `uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`.

- [ ] **Step 1: Write the failing container contract** that builds the image, starts it with `TESTPILOT_SEED_DEMO=true`, and checks `/healthz`, `/`, `/openapi.json`, `/demo/`, and `/api/v1/projects`.
- [ ] **Step 2: Run the contract and confirm the root Dockerfile is missing.**
- [ ] **Step 3: Implement** the multi-stage image. Copy `frontend/package*.json`, install/build with `VITE_API_URL=/api/v1`, install backend dependencies and Chromium, copy `demo-app`, migrations, and compiled frontend, then bind to `$PORT`.
- [ ] **Step 4: Run `docker build -t testpilot-ai:live .` and the container contract; confirm all same-origin endpoints respond.**
- [ ] **Step 5: Commit** with `build: add single-service production image`.

---

### Task 3: Render deployment definition and documentation

**Files:**
- Create: `render.yaml`
- Modify: `.env.example`
- Modify: `README.md`
- Modify: `docs/verification.md`
- Modify: `docs/security.md`
- Test: `scripts/validate-render-config.py` or a documented `docker compose config`/YAML validation command.

**Interfaces:**
- `render.yaml` defines one public web service from the root Dockerfile, health check `/healthz`, free plan, and safe environment values:
  - `TESTPILOT_LLM_PROVIDER=mock`
  - `TESTPILOT_SEED_DEMO=true`
  - `TESTPILOT_TARGET_ALLOWLIST` scoped to the Render service hostname
  - `TESTPILOT_CORS_ORIGINS` scoped to the same origin
  - `TESTPILOT_DATABASE_URL=sqlite:////tmp/testpilot.db`
- README gets a “Live demo deployment” section with exact Render dashboard steps, environment notes, free-tier limitations, and the final public URL placeholder.

- [ ] **Step 1: Write a config validation test** asserting the Blueprint has one service, Docker deployment, `/healthz`, mock provider, and no secret values.
- [ ] **Step 2: Run it and confirm `render.yaml` is absent.**
- [ ] **Step 3: Implement** the Blueprint and documentation. Do not put an API key in YAML. Explain that Render sleep/ephemeral storage is acceptable for a portfolio demo but not production.
- [ ] **Step 4: Run YAML/config validation, `git diff --check`, and inspect the rendered environment values for secrets.**
- [ ] **Step 5: Commit** with `docs: document live Render deployment`.

---

### Task 4: Production browser and recruiter smoke test

**Files:**
- Modify: `backend/tests/test_demo_e2e.py` if the same-origin target URL needs a fixture update.
- Create: `frontend/src/test/live-contract.test.ts` only for pure production URL/evidence behavior if needed.
- Modify: `docs/verification.md`.

**Interfaces:**
- The live smoke path is: open `/` → select/seed `demo-store` → open project → open Tests/Explorer/Executions → trigger a mock workflow with auto-approval → inspect metrics/evidence.

- [ ] **Step 1: Write the failing smoke assertions** for same-origin `VITE_API_URL`, evidence URL resolution, `/demo/`, and a seeded project visible through the API.
- [ ] **Step 2: Run the focused smoke test against the local production container and record the failure before implementation.**
- [ ] **Step 3: Implement any final production-only fixes without weakening local behavior or security allowlists.**
- [ ] **Step 4: Run the full verification set:**
  - `make test`
  - `make lint`
  - `npm run build`
  - `docker build -t testpilot-ai:live .`
  - container health/API/dashboard Playwright smoke
- [ ] **Step 5: Commit** with `test: verify single-service live demo`.

---

### Task 5: Push and publish the recruiter link

**Files:**
- Modify: `README.md` with the actual Render URL after deployment.
- Modify: `docs/verification.md` with the deployed URL and timestamp.

- [ ] **Step 1: Create/update the Render service from `render.yaml` connected to `main`.**
- [ ] **Step 2: Wait for `/healthz` and run the live browser smoke path against the public URL.**
- [ ] **Step 3: Confirm the demo seed, dashboard deep links, screenshots, and OpenAPI docs work publicly.**
- [ ] **Step 4: Add the actual live URL to README and documentation.**
- [ ] **Step 5: Commit the URL update and push `main`.**

## Self-review

- The plan keeps one deployable service, matching the recruiter goal and avoiding cross-origin evidence bugs.
- The existing local API and frontend workflows remain intact; only the production serving path is added.
- Render free-tier data loss is documented rather than hidden.
- No production LLM key, authentication claim, or native Android claim is introduced.
- Security review focus covers route precedence, SPA deep links, dynamic ports, safe environment values, and evidence URLs.
