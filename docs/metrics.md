# Metrics

Every number shown in the dashboard is computed from persisted rows by `backend/app/metrics/engine.py`. No metric reads LLM output, and no metric fills a missing value with zero.

## Null semantics

A rate is `null` whenever the denominator is zero:

| Situation | Result |
| --- | --- |
| No execution yet | `pass_rate: null` |
| All tests blocked or skipped | `pass_rate: null` (not `0%`) |
| No adjudicated defects | `precision: null` |
| No benchmark ground truth | `recall: null` |

The UI renders `null` as `—` with an explanatory tooltip. The API never emits `NaN`.

## Definitions

Results are collapsed to the **latest attempt per test** within the selected execution before rates are computed.

| Metric | Formula | Denominator |
| --- | --- | --- |
| `pass_rate` | passed / executed | latest results with status `passed` or `failed`/`error` (blocked and skipped excluded) |
| `first_attempt_pass_rate` | attempt-1 passed / attempt-1 executed | tests with a recorded first attempt |
| `completion_rate` | executed tests / scheduled | `execution_runs.scheduled` snapshot |
| `requirements_coverage` | requirements with ≥1 linked test / requirements | all project requirements |
| `requirements_execution_coverage` | requirements covered by an executed test / requirements | all project requirements |
| `automation_coverage` | approved tests with a compiled program / approved tests | approved tests |
| `screen_coverage` | discovered screens whose elements are targeted by a test / discovered screens | crawled screens |
| `flake_rate` | tests that failed then passed on retry / tests that ultimately passed | final passes |
| `recall` | seeded defects whose feature has an open report / seeded defects | `benchmark_defects` (ground truth) |
| `precision` | confirmed reports / adjudicated reports | reports with `confirmed` or `rejected` adjudication |

`passed_after_retry` counts as passed for `pass_rate`, but the test still contributes to `first_attempt_pass_rate` and `flake_rate`.

`skipped` results carry a reason (`no compiled automation program`, `requires an Android device; the active driver is web`, `test is rejected, not approved`). Skipped tests stay in the scheduled denominator and out of the execution denominator.

## Release readiness

```text
open critical defects > 0        → not_ready
pass_rate is null                → at_risk  ("No executed results yet")
pass_rate < 90%                  → at_risk
blocked tests > 0                → at_risk
otherwise                        → ready
```

A critical open defect blocks release even at 100% pass rate. Reasons are returned as a list and displayed verbatim.

## Worked example (bundled benchmark)

Measured with `make demo`:

- 13 scheduled, 12 executed, 1 skipped (Android lifecycle test on a web driver)
- 7 passed, 5 failed → `pass_rate = 7 / 12 = 58.3%`
- 7 of 13 passed on attempt 1 → `first_attempt_pass_rate = 53.8%`
- All five seeded defect features have reports → `recall = 100%`
- No reports adjudicated yet → `precision = null`
- Cart total defect carries `critical` severity from the requirement risk → `not_ready`

The pipeline finds the seeded defects because the tests encode the requirements, not because the mock reads `ground-truth.json`. Ground truth is joined only in the metrics layer for recall.
