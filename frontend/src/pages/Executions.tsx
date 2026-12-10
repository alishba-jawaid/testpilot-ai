import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Clock,
  ListChecks,
  MonitorSmartphone,
  PlayCircle,
  Radio,
  Search,
  Timer,
} from "lucide-react";
import type { Run } from "@/lib/types";
import { githubishError, useRuns } from "@/lib/hooks";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import {
  computeDuration,
  formatCount,
  formatDate,
  formatDuration,
  formatRate,
  formatValue,
} from "@/lib/format";
import {
  isRunOpen,
  resultCounts,
  resultPassRate,
  sortRunsByStarted,
} from "@/lib/runs";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Select } from "@/components/ui/Select";
import { TableSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Dash } from "@/components/ui/Tooltip";
import {
  TableWrap,
  THead,
  TBody,
  TR,
  TH,
  TD,
} from "@/components/ui/Table";

const RUN_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "running", label: "Running" },
  { value: "queued", label: "Queued" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
  { value: "cancelled", label: "Cancelled" },
];

function deviceLabel(device: Record<string, unknown> | null | undefined): string {
  if (!device) return "—";
  const parts = ["platform", "device", "name", "browser", "os"]
    .map((key) => (device[key] !== undefined ? formatValue(device[key]) : null))
    .filter((value): value is string => !!value && value !== "—");
  return parts.length ? parts.join(" · ") : "—";
}

export function ExecutionsPage() {
  const { id } = useParams();
  const projectId = Number(id);
  useDocumentTitle("Executions");
  const query = useRuns(projectId);
  const [status, setStatus] = useState("");

  const allRuns = query.data ? sortRunsByStarted(query.data) : [];
  const runs = status
    ? allRuns.filter((run) => run.status.toLowerCase() === status)
    : allRuns;
  const activeRuns = allRuns.filter(isRunOpen);
  const latest = allRuns[0];

  const totalResults = useMemo(
    () => allRuns.reduce((sum, run) => sum + (run.results?.length ?? 0), 0),
    [allRuns],
  );

  if (query.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Executions" description="Loading runs…" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-20" />
          ))}
        </div>
        <Card>
          <TableSkeleton rows={6} cols={6} />
        </Card>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-5">
        <PageHeader title="Executions" description="Test runs and per-step evidence." />
        <ErrorState
          title="Could not load executions"
          message={githubishError(query.error)}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Executions"
        description="Runs are immutable snapshots of executed tests, including retries and evidence. Active runs refresh every 2 seconds."
        meta={
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-2xs text-muted"
          >
            {activeRuns.length > 0 ? (
              <>
                <Radio className="h-3 w-3 animate-pulse text-accent" aria-hidden="true" />
                {activeRuns.length} active run{activeRuns.length === 1 ? "" : "s"} · live
              </>
            ) : (
              <>
                <Clock className="h-3 w-3" aria-hidden="true" />
                No active runs · not polling
              </>
            )}
          </span>
        }
        actions={
          <Link
            to={`/projects/${projectId}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-medium hover:bg-surface-2"
          >
            <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Run workflow
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total runs" value={allRuns.length} icon={<Activity className="h-3.5 w-3.5" />} />
        <Stat label="Active runs" value={activeRuns.length} icon={<Radio className="h-3.5 w-3.5" />} />
        <Stat label="Results captured" value={totalResults} icon={<ListChecks className="h-3.5 w-3.5" />} />
        <div className="rounded-xl border border-line bg-surface p-3.5 shadow-panel">
          <p className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wide text-muted">
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            Latest pass rate
          </p>
          <p className="mt-1 text-xl font-semibold tabular">
            {latest && resultPassRate(latest.results ?? []) !== null ? (
              formatRate(resultPassRate(latest.results ?? []))
            ) : (
              <Dash reason="The latest run has no executed results." />
            )}
          </p>
        </div>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">Run history</h2>
            <Badge variant="outline">{formatCount(runs.length)} runs</Badge>
          </div>
          <Select
            aria-label="Filter runs by status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            options={RUN_STATUS_OPTIONS}
            className="h-8 w-40 text-xs"
          />
        </div>

        {runs.length === 0 ? (
          <div className="p-4">
            {status ? (
              <EmptyState
                compact
                icon={<Search className="h-4 w-4" />}
                title="No runs match this status"
                description="Clear the status filter to see all executions."
                action={
                  <button
                    type="button"
                    onClick={() => setStatus("")}
                    className="inline-flex h-8 items-center rounded-md border border-line bg-surface px-2.5 text-xs font-medium hover:bg-surface-2"
                  >
                    Clear filter
                  </button>
                }
              />
            ) : (
              <EmptyState
                icon={<Activity className="h-4 w-4" />}
                title="No executions yet"
                description="Start a workflow from the project page. When tests run, each attempt, failure category, and piece of evidence is listed here."
                action={
                  <Link
                    to={`/projects/${projectId}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-xs font-medium text-accent-fg hover:opacity-90"
                  >
                    <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Open project
                  </Link>
                }
              />
            )}
          </div>
        ) : (
          <TableWrap>
            <THead>
              <TR>
                <TH>Run</TH>
                <TH>Status</TH>
                <TH>Device</TH>
                <TH>Version</TH>
                <TH>Results</TH>
                <TH className="text-right">Pass rate</TH>
                <TH>Started</TH>
                <TH className="text-right">Duration</TH>
                <TH className="text-right" />
              </TR>
            </THead>
            <TBody>
              {runs.map((run: Run) => {
                const counts = resultCounts(run.results ?? []);
                const passRate = resultPassRate(run.results ?? []);
                return (
                  <TR key={run.id} className="hover:bg-surface-2/50">
                    <TD>
                      <Link
                        to={`/projects/${projectId}/executions/${run.id}`}
                        className="font-medium hover:text-accent"
                      >
                        Run #{run.id}
                      </Link>
                      {run.scheduled ? (
                        <Badge variant="neutral" className="ml-2">
                          Scheduled
                        </Badge>
                      ) : null}
                    </TD>
                    <TD>
                      <StatusBadge status={run.status} />
                    </TD>
                    <TD className="max-w-[200px] truncate text-xs text-muted">
                      {deviceLabel(run.device)}
                    </TD>
                    <TD className="font-mono text-2xs text-muted">{run.app_version || "—"}</TD>
                    <TD className="tabular text-xs">{formatCount(counts.total)}</TD>
                    <TD className="text-right tabular text-xs">
                      {passRate === null ? (
                        <Dash reason="No executed results in this run." />
                      ) : (
                        formatRate(passRate)
                      )}
                    </TD>
                    <TD className="whitespace-nowrap text-xs text-muted">
                      {formatDate(run.started_at)}
                    </TD>
                    <TD className="text-right tabular text-xs text-muted">
                      {formatDuration(computeDuration(run.started_at, run.finished_at))}
                    </TD>
                    <TD className="text-right">
                      <Link
                        to={`/projects/${projectId}/executions/${run.id}`}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-2xs font-medium text-muted hover:bg-surface-2 hover:text-fg"
                      >
                        Open
                        <ArrowRight className="h-2.5 w-2.5" aria-hidden="true" />
                      </Link>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </TableWrap>
        )}
      </Card>

      <p className="flex items-center gap-1.5 text-2xs text-muted">
        <MonitorSmartphone className="h-3 w-3" aria-hidden="true" />
        Device details are rendered from the run payload exactly as reported.
      </p>
    </div>
  );
}

function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: number | null | undefined;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3.5 shadow-panel">
      <p className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wide text-muted">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tabular">
        {value === null || value === undefined ? <Dash /> : formatCount(value)}
      </p>
    </div>
  );
}
