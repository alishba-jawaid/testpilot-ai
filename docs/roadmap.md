# Roadmap and honest gaps

## Shipped in v0.1.0

- Persisted ten-node workflow with approval gate, pause/resume/cancel, idempotent advance and budgets.
- Deterministic provider plus OpenAI-compatible adapter (OpenAI, Gemini endpoint, OpenRouter, NVIDIA, Ollama).
- Real Playwright execution of the bundled storefront, screenshots and console capture.
- Bounded crawler, screen map, generated tests, edge cases, risk ranking and allowlisted DSL compiler.
- Retry attempts preserved separately, flake detection, failure taxonomy, defect reports with adjudication.
- Database-derived metrics with null-denominator semantics and release readiness.
- React dashboard with nine views, dark/light themes and explicit empty/error states.
- Docker Compose, GitHub Actions workflow, Alembic baseline, ADR, docs and recorded verification.

## Deliberately out of scope for the prototype

| Gap | Why | Next step |
| --- | --- | --- |
| Authentication / RBAC | Single-operator demo | OIDC + project-scoped roles |
| PostgreSQL deployment | SQLite keeps the demo self-contained | Switch `database_url`; migrations already use SQLAlchemy |
| Real Android device run | No SDK/emulator on the build machine | Enable the Appium adapter in CI with a device farm, mark runs `real` |
| Real-LLM benchmark | No API keys, cost, non-determinism | Evaluate GPT-4o-mini / Gemini / local Ollama against the same benchmark; publish precision/recall |
| Visual regression | Different problem class | Screenshot baselines per screen signature |
| Accessibility audit | Would need axe-core integration | Add axe scan step to exploration |
| Network mocking / offline tests | Demo has no backend | Service-worker or proxy-based fault injection |
| Deep crawl coverage | Mutating actions are intentionally not clicked | Scripted persona flows with explicit consent |
| Secret vault | Env vars are enough for local use | Vault/SM integration |

## Quality backlog

1. **Selectors by role and name.** `data-testid` is reliable for the demo; real apps vary. Prefer role + accessible name with test-id fallback.
2. **Evidence retention.** Add a retention policy and size caps for `var/evidence`.
3. **Metric history UI.** `metric_snapshots` is written but not surfaced as a chart.
4. **Approval partials.** The gate is all-or-nothing per run; support approving a subset and re-running the rest.
5. **Failure grouping.** Defect signatures are feature + normalised message; adopt stack-trace/trace grouping.
6. **SSE reconnect.** The stream is simple polling; add `Last-Event-ID` support.
7. **Multi-project concurrency.** One active workflow per project is enforced; workers are threads. Move to a queue for scale.

## Benchmark growth

The storefront currently seeds five defects across auth, cart, checkout, orders and search. Adding defects (race conditions, pagination, accessibility) is the cheapest way to stress the pipeline without changing its architecture. Ground truth lives in `demo-app/ground-truth.json` and is used only by the metrics join.
