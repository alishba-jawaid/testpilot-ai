import type { Result, Run } from "./types";
import { isTerminalRunStatus } from "./hooks";

export const RESULT_STATUSES = [
  "passed",
  "passed_after_retry",
  "failed",
  "blocked",
  "skipped",
  "error",
  "not_run",
] as const;

export type ResultStatus = (typeof RESULT_STATUSES)[number];

export function resultCounts(results: Result[]): Record<string, number> & { total: number } {
  const counts: Record<string, number> = {
    passed: 0,
    passed_after_retry: 0,
    failed: 0,
    blocked: 0,
    skipped: 0,
    error: 0,
    not_run: 0,
  };
  for (const result of results) {
    counts[result.status] = (counts[result.status] ?? 0) + 1;
  }
  return { ...counts, total: results.length };
}

/** Pass rate over executed results (skips and not_run are not a denominator). */
export function resultPassRate(results: Result[]): number | null {
  const executed = results.filter(
    (result) => result.status !== "skipped" && result.status !== "not_run",
  );
  if (executed.length === 0) return null;
  const passed = executed.filter(
    (result) => result.status === "passed" || result.status === "passed_after_retry",
  ).length;
  return passed / executed.length;
}

export function groupByTest(results: Result[]): Array<{
  test_case_id: number;
  test_key: string;
  title: string;
  attempts: Result[];
}> {
  const groups = new Map<number, Result[]>();
  for (const result of results) {
    const list = groups.get(result.test_case_id) ?? [];
    list.push(result);
    groups.set(result.test_case_id, list);
  }
  return Array.from(groups.entries())
    .map(([test_case_id, attempts]) => {
      const sorted = [...attempts].sort((a, b) => a.attempt - b.attempt);
      return {
        test_case_id,
        test_key: sorted[0]?.test_key ?? `#${test_case_id}`,
        title: sorted[0]?.title ?? "",
        attempts: sorted,
      };
    })
    .sort((a, b) => a.test_key.localeCompare(b.test_key));
}

export function isRunOpen(run: Run): boolean {
  return !isTerminalRunStatus(run.status) && !run.finished_at;
}

export function sortRunsByStarted(runs: Run[]): Run[] {
  return [...runs].sort((a, b) => {
    const aTime = new Date(a.started_at).getTime();
    const bTime = new Date(b.started_at).getTime();
    if (Number.isNaN(aTime) && Number.isNaN(bTime)) return b.id - a.id;
    if (Number.isNaN(aTime)) return 1;
    if (Number.isNaN(bTime)) return -1;
    return bTime - aTime;
  });
}

export function flakyCandidates(runs: Run[]): Set<number> {
  const counts = new Map<number, number>();
  const flaky = new Set<number>();
  for (const run of runs) {
    for (const result of run.results ?? []) {
      counts.set(result.test_case_id, (counts.get(result.test_case_id) ?? 0) + 1);
      if (result.status === "passed_after_retry" || result.first_attempt === false) {
        flaky.add(result.test_case_id);
      }
    }
  }
  for (const [testId, count] of counts) {
    if (count > 1) flaky.add(testId);
  }
  return flaky;
}
