# Contributing to TestPilot AI

Thanks for contributing. TestPilot AI is an intentionally small,
evidence-driven prototype, so changes should preserve determinism, auditability,
and honest metrics.

## Local setup

```bash
git clone https://github.com/alishba-jawaid/testpilot-ai.git
cd testpilot-ai
make bootstrap
```

The default provider is offline `mock`; no API key is needed for tests or the
benchmark demo.

## Development loop

1. Create a focused branch from `main`.
2. Read the relevant design and architecture docs.
3. Write a failing test before production code for behavior changes.
4. Keep evidence and metric semantics explicit.
5. Run the full checks before opening a PR:

   ```bash
   make test
   make lint
   cd frontend && npm run build
   docker compose config -q
   ```

6. Update documentation when changing API contracts, metrics, security
   behavior, or user-facing workflows.

## Review expectations

- Do not add secrets, tokens, credentials, or real customer data.
- Do not execute generated Python or arbitrary model output.
- Keep unknown DSL actions rejected before driver execution.
- Preserve the original evidence when adding retries.
- Metrics must be calculated from persisted execution data. A zero denominator
  must remain `null`, not become `0`.
- Do not describe Playwright web automation as native Android automation.
- Clearly label simulated Android behavior.

## Pull requests

Include:

- a concise summary and motivation
- tests added or updated
- verification commands and results
- screenshots for dashboard changes
- documentation updates or an explanation of why none are needed

