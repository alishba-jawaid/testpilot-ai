# TestPilot AI Live Demo Deployment Design

## Intent

Make TestPilot AI directly visitable from a portfolio with one public URL. A
recruiter should be able to open the link, see the React dashboard, seed or
inspect the benchmark storefront, and run the offline QA workflow without
installing Python, Node, Chromium, or an API key.

## Approach

Use one Docker-based Render Web Service:

```text
https://<render-service>.onrender.com
        │
        ├── /                 React/Vite dashboard
        ├── /api/v1           FastAPI API
        ├── /demo             benchmark storefront
        ├── /evidence         screenshots and logs
        └── /docs             OpenAPI documentation
```

The frontend will use the same-origin API path (`/api/v1`), eliminating
production CORS and cross-domain evidence URL problems. Render's free
subdomain is sufficient for the portfolio; a custom domain remains optional
and is not part of this change.

## Goals

- One public recruiter-friendly URL.
- One deployable container with the existing Playwright Chromium runtime.
- Automatic health check and clear deployment instructions.
- No secrets or paid LLM provider required.
- Demo seed data available from the dashboard and optionally on startup.
- Preserve the existing local development workflow and API contract.
- Keep target/provider host allowlists active in the public deployment.

## Non-goals

- Production authentication, RBAC, billing, or multi-tenancy.
- Durable production storage.
- Real Android emulator execution.
- A custom purchased domain.
- Replacing the deterministic mock provider.

## Runtime design

1. A multi-stage Docker build compiles `frontend/` with Node 24.
2. The Python runtime image installs the backend and Playwright Chromium.
3. The compiled frontend is copied into the runtime image.
4. FastAPI serves the frontend at `/` and keeps API/static mounts ahead of the
   SPA fallback.
5. The process binds to Render's `$PORT`, defaulting to `8000` locally.
6. Render calls `/healthz` for readiness.
7. `TESTPILOT_LLM_PROVIDER=mock` is the production demo default.
8. A configurable startup seed creates the `demo-store` project idempotently,
   using the Render public URL as its demo target.

## Data and limitations

The free deployment uses SQLite and local evidence storage for demonstration
only. Render free instances may sleep and their local filesystem is
ephemeral, so runs, screenshots, and seeded rows can disappear after a
restart. The dashboard will provide a seed action so the demo is recoverable.
The deployment documentation will explicitly state this limitation.

## Security boundary

- No provider API key is configured in the public demo.
- Project target hosts remain restricted by `TESTPILOT_TARGET_ALLOWLIST`.
- Provider host validation remains enabled.
- The browser request guard prevents redirects/resources from leaving the
  configured host.
- The public demo is not presented as an authenticated production service.

## Deployment files

- Root `Dockerfile`: multi-stage frontend/backend image.
- `render.yaml`: Render service definition and safe demo environment.
- `backend/app/main.py`: same-origin SPA static serving.
- `README.md`: one-click Render deployment instructions and live-demo notes.
- `docs/verification.md`: local build and deployment verification.

## Acceptance criteria

- `docker build -t testpilot-ai .` succeeds.
- Container responds successfully at `/healthz`.
- Container serves the dashboard at `/`.
- `/api/v1/projects`, `/demo/`, `/docs`, and `/openapi.json` work on the same
  origin.
- `VITE_API_URL=/api/v1` is used in the production build.
- A recruiter can seed the demo and see the benchmark project without a key.
- Existing backend and frontend tests remain green.
