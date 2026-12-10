# TestPilot AI — Frontend

React 19 + TypeScript + Vite dashboard for the TestPilot AI QA automation API. TanStack Query, React Router, Tailwind CSS, Recharts, and hand-rolled accessible UI primitives.

## Commands

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # tsc -b && vite build
npm test -- --run  # Vitest + Testing Library
npm run preview
```

The dev server proxies `/api`, `/evidence`, and `/demo` to `http://127.0.0.1:8000`.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `/api/v1` | Base URL for all API requests |

Create `frontend/.env.local` to point at a remote API. Never put API keys in frontend env files — keys are read from the backend environment and are never displayed or accepted by this UI.

## Behaviour notes

- No mock or fallback data. Empty datasets show instructive empty states; undefined denominators render `—` with an explanatory tooltip.
- Select a project in the sidebar. The choice persists in `localStorage`; project routes keep it in sync.
- Workflows and active runs poll every 2 seconds and stop at a terminal status.
- The workflow approval panel lists draft tests, records approve/reject decisions, and explicitly attributes decisions to your review.
- Screens are a crawl snapshot, not proof of total app coverage.
- To populate a fresh instance, use **Seed demo project** on the Projects page (`POST /demo/seed`).
- Theme (light/dark) is stored in `localStorage` and applied via the `class` attribute on `<html>`.

## Structure

```
src/
  app/          query/theme/project providers
  components/   layout, workflow, charts, UI primitives
  lib/          API client, contract types, formatting, hooks, exports
  pages/        one file per route
  test/         Vitest setup and tests
```
