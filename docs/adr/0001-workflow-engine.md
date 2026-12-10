# ADR-0001: Persisted DAG runner instead of LangGraph at runtime

- **Status:** accepted
- **Date:** 2026-12-10

## Context

The product needs a ten-step agent pipeline with a human approval gate, restartability, budgets, and an auditable node timeline. Candidate implementations were LangGraph/LangChain and a small in-repo state machine.

The prototype also needs to run offline with no API key, ship in one process, and expose exact run state to a dashboard.

## Decision

Implement a persisted DAG runner in `backend/app/workflow/engine.py`:

- Ordered node registry with a stable node contract (`(ctx) -> dict`).
- `WorkflowRun.state` holds checkpoints plus approval state; `NodeRun` rows hold the timeline.
- One transaction per node. `advance()` is idempotent and resumes from `node_outputs`.
- Budget and status guards are engine concerns, not node concerns.

The node contract is intentionally LangGraph-shaped (state in, state delta out), so a later migration to a graph runtime is mechanical.

## Consequences

**Positive**

- No heavy runtime dependency or framework upgrade risk.
- Approval, pause, cancel and resume are explicit and testable in isolation.
- Run state is trivially serialisable and already surfaced over REST/SSE.
- Tests can inject a fake graph (`nodes={"a": ..., "b": ...}`) without a framework.

**Negative**

- No built-in parallel branches, checkpoint backends, or human-in-the-loop UI primitives.
- We own retry/resume semantics and must keep them correct (covered by engine tests).
- More code to maintain if the pipeline grows into arbitrary graphs.

## Alternatives considered

- **LangGraph**: strong fit for agent graphs, but adds a large dependency, opinionated checkpointing, and runtime weight for a linear pipeline; harder to keep fully offline and deterministic in CI.
- **Celery/queue**: good for distribution, unnecessary for a single-process prototype; still needs the same state machine.
- **Temporal**: excellent durability, heavy operational footprint for a demo.

## Revisit when

- The workflow needs parallel fan-out or per-node retries with backoff.
- Multiple workers must process the same run concurrently.
- The dashboard needs partial graph execution or time-travel checkpoints.
