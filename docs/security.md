# Security model

This is a prototype; treat it as a trusted-operator tool, not a hardened multi-tenant service.

## Secrets

- Provider keys are read from environment variables only (`TESTPILOT_*_API_KEY`). They are never written to the database, logs, fixtures, screenshots, or API responses.
- `GET /api/v1/settings/provider` returns `has_key: true|false`; there is no field that can return a key.
- `PUT` accepts provider kind, model, base URL and budgets only. Supplying a key in the body is ignored (the schema does not declare one) and is never persisted.
- `.env` is git-ignored; `.env.example` contains placeholders only.
- The demo provider requires no key, so CI and screenshots cannot leak one.

Known limitation: keys passed through process environment are visible to anything that can read the process environment. A production deployment should use a secret manager and separate worker identities.

## Untrusted model output

- The model may only emit a JSON automation program. The server validates every action against `ALLOWED_ACTIONS` before calling a driver. Unknown actions raise `UnsafeActionError` and are recorded as `automation_defect`.
- Generated Python is an artifact for humans. It is never imported or executed by the server.
- Destructive verbs (`purchase`, `delete_account`, `send_external`) are explicitly outside the allowlist.
- Element locators come from `data-testid`/accessibility ids; the crawler follows links only and does not activate mutating controls.
- Model output is schema-validated with Pydantic; extra fields are ignored.

## Execution isolation

- The executor uses explicit waits and a per-step timeout. Every failure captures a screenshot and console output before the driver is closed.
- One driver context per suite run; contexts are closed in a `finally` block.
- Evidence files are written under `evidence_dir` with a run/test prefix. Paths returned by the API are relative, preventing arbitrary filesystem reads through the static mount.
- Android runs require an explicit `android` driver. Web runs skip Android-only tests instead of attempting unsupported actions.

## Human-in-the-loop

- Interactive workflows stop at `awaiting_approval`. Only approved tests execute.
- The approval actor is recorded in workflow state (`approvals: [{test_id, decision, actor}]`).
- `auto_approve` is a stored attribute of the run, shown in the dashboard and demo output. The demo uses it deliberately.
- Defect reports start as `pending`; precision counts only human adjudications.

## Network and HTTP

- CORS is restricted to the configured dashboard origins.
- Provider HTTP calls use timeouts and bounded exponential backoff with jitter.
- The demo storefront is static and same-origin; the crawler refuses external origins and skips binary/asset extensions.
- Project target hosts must be listed in `TESTPILOT_TARGET_ALLOWLIST`; the default
  only permits local development hosts. Provider URLs are restricted to their
  known provider hosts, loopback Ollama, or an explicitly configured
  `TESTPILOT_PROVIDER_ALLOWED_HOSTS` entry for a custom OpenAI-compatible
  endpoint.
- The Playwright context aborts requests to hosts outside the target host,
preventing redirects and page resources from silently reaching another host.
- The Render Blueprint keeps the recruiter demo same-origin and restricts
  `TESTPILOT_TARGET_ALLOWLIST` to the service hostname. If Render assigns a
  different hostname, update that value before exposing the service.
- The public free-tier deployment has no authentication/RBAC and uses
  ephemeral SQLite/evidence storage. It must not receive customer data or
  secrets.

## Not implemented

Authentication, authorisation/RBAC, audit log shipping, encryption at rest, and
sandboxing of the browser process are not implemented. Target/provider host
allowlists are implemented, but authentication is still required before
exposing the service beyond a trusted network.
