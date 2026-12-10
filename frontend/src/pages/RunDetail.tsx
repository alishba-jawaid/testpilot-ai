import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronRight,
  FileWarning,
  ImageIcon,
  ListChecks,
  MonitorSmartphone,
  Radio,
  RotateCcw,
  ShieldAlert,
  Terminal,
  Timer,
} from "lucide-react";
import type { Result, ResultStep } from "@/lib/types";
import { githubishError, useRun } from "@/lib/hooks";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import {
  computeDuration,
  formatCount,
  formatDate,
  formatDuration,
  formatRate,
  formatValue,
  humanize,
} from "@/lib/format";
import {
  groupByTest,
  isRunOpen,
  resultCounts,
  resultPassRate,
} from "@/lib/runs";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { Skeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Dialog } from "@/components/ui/Dialog";
import { EvidenceImage } from "@/components/EvidenceImage";
import { Dash } from "@/components/ui/Tooltip";
import {
  TableWrap,
  THead,
  TBody,
  TR,
  TH,
  TD,
} from "@/components/ui/Table";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | "passed" | "failed" | "blocked" | "skipped" | "error" | "not_run";

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "passed", label: "Passed" },
  { value: "failed", label: "Failed" },
  { value: "blocked", label: "Blocked" },
  { value: "skipped", label: "Skipped" },
  { value: "error", label: "Error" },
  { value: "not_run", label: "Not run" },
];

function matchesFilter(status: string, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "passed") return status === "passed" || status === "passed_after_retry";
  return status === filter;
}

function allScreenshots(result: Result): string[] {
  const shots = [...(result.evidence?.screenshots ?? [])];
  for (const step of result.steps ?? []) {
    if (step.screenshot_path) shots.push(step.screenshot_path);
  }
  return Array.from(new Set(shots));
}

export function RunDetailPage() {
  const { id, runId } = useParams();
  const projectId = Number(id);
  const numericRunId = Number(runId);
  const validRunId = Number.isInteger(numericRunId) && numericRunId > 0;
  const query = useRun(validRunId ? numericRunId : null);
  const run = query.data;
  useDocumentTitle(run ? `Run #${run.id}` : "Execution");

  const [filter, setFilter] = useState<StatusFilter>("all");
  const [retriesOnly, setRetriesOnly] = useState(false);
  const [activeResult, setActiveResult] = useState<Result | null>(null);
  const [lightbox, setLightbox] = useState<{ path: string; alt: string } | null>(null);

  const groups = useMemo(() => (run ? groupByTest(run.results ?? []) : []), [run]);

  const visibleGroups = useMemo(
    () =>
      groups
        .map((group) => ({
          ...group,
          attempts: group.attempts.filter((attempt) => {
            if (!matchesFilter(attempt.status, filter)) return false;
            if (retriesOnly && attempt.first_attempt && attempt.attempt <= 1) return false;
            return true;
          }),
        }))
        .filter((group) => group.attempts.length > 0),
    [groups, filter, retriesOnly],
  );

  const counts = useMemo(() => resultCounts(run?.results ?? []), [run]);
  const passRate = run ? resultPassRate(run.results ?? []) : null;

  if (!validRunId) {
    return (
      <ErrorState
        title="Invalid run"
        message="The run identifier in this URL is not valid."
        onRetry={() => window.history.back()}
      />
    );
  }

  if (query.isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-20" />
          ))}
        </div>
        <Card>
          <TableSkeleton rows={8} cols={6} />
        </Card>
      </div>
    );
  }

  if (query.isError || !run) {
    return (
      <div className="space-y-5">
        <Link
          to={`/projects/${projectId}/executions`}
          className="inline-flex items-center gap-1 text-xs text-muted hover:text-fg"
        >
          <ArrowLeft className="h-3 w-3" aria-hidden="true" />
          Back to executions
        </Link>
        <ErrorState
          title="Run not found"
          message={githubishError(query.error)}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }

  const active = isRunOpen(run);
  const failedCount = (counts.failed ?? 0) + (counts.error ?? 0);
  const summaryEntries = Object.entries(run.summary ?? {}).filter(
    ([, value]) => value !== null && value !== undefined,
  );

  return (
    <div className="space-y-5">
      <div>
        <Link
          to={`/projects/${projectId}/executions`}
          className="mb-2 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"
        >
          <ArrowLeft className="h-3 w-3" aria-hidden="true" />
          All executions
        </Link>
        <PageHeader
          title={`Run #${run.id}`}
          description={
            <>
              {formatDate(run.started_at)} · {run.app_version || "Version not reported"} ·{" "}
              {run.scheduled ? "Scheduled run" : "Ad hoc run"}
            </>
          }
          meta={
            <>
              <StatusBadge status={run.status} />
              {run.device && Object.keys(run.device).length > 0 ? (
                <span className="inline-flex items-center gap-1 text-2xs text-muted">
                  <MonitorSmartphone className="h-3 w-3" aria-hidden="true" />
                  {Object.entries(run.device)
                    .slice(0, 3)
                    .map(([key, value]) => `${humanize(key)}: ${formatValue(value)}`)
                    .join(" · ")}
                </span>
              ) : null}
              {active ? (
                <span className="inline-flex items-center gap-1 text-2xs text-accent">
                  <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
                  Live · refreshing every 2s
                </span>
              ) : null}
            </>
          }
          actions={
            <Button
              variant="secondary"
              onClick={() => void query.refetch()}
              loading={query.isFetching}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
          }
        />
      </div>

      <div aria-live="polite" className="sr-only">
        Run {run.id} is {humanize(run.status)}. {formatCount(counts.total)} results recorded.
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <RunStat
          label="Results"
          value={counts.total}
          footer={`${formatCount(counts.passed + counts.passed_after_retry)} passed`}
          icon={<ListChecks className="h-3.5 w-3.5" />}
        />
        <RunStat
          label="Pass rate"
          value={passRate !== null ? formatRate(passRate) : null}
          footer={
            passRate === null
              ? "No executed results"
              : `${formatCount(failedCount)} failed or errored`
          }
          nullReason="No executed results in this run."
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          tone={passRate !== null && passRate < 0.8 ? "warning" : "default"}
        />
        <RunStat
          label="Failed / error"
          value={failedCount}
          footer={`${formatCount(counts.blocked)} blocked · ${formatCount(counts.skipped)} skipped`}
          icon={<ShieldAlert className="h-3.5 w-3.5" />}
          tone={failedCount > 0 ? "danger" : "default"}
        />
        <RunStat
          label="Duration"
          value={formatDuration(computeDuration(run.started_at, run.finished_at))}
          footer={
            run.finished_at ? `Finished ${formatDate(run.finished_at)}` : "Still running"
          }
          icon={<Timer className="h-3.5 w-3.5" />}
          isText
          nullReason={
            run.finished_at
              ? "Start or finish time was missing or invalid."
              : "Run has not finished yet."
          }
        />
      </div>

      <Card>
        <CardHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              Results
              <Badge variant="outline">{formatCount(counts.total)} attempts</Badge>
              {counts.passed_after_retry > 0 ? (
                <Badge variant="success">
                  {formatCount(counts.passed_after_retry)} passed after retry
                </Badge>
              ) : null}
            </span>
          }
          description="Filter by result status. Attempts from the same test are grouped in order; select a row to inspect steps and evidence."
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 pt-1.5">
          <Tabs
            value={filter}
            onChange={(value) => setFilter(value as StatusFilter)}
            items={FILTERS.map((item) => ({
              value: item.value,
              label: item.label,
              count:
                item.value === "all"
                  ? counts.total
                  : item.value === "passed"
                    ? (counts.passed ?? 0) + (counts.passed_after_retry ?? 0)
                    : (counts[item.value] ?? 0),
            }))}
            className="border-b-0"
            label="Filter results by status"
          />
          <label className="flex cursor-pointer items-center gap-1.5 py-1.5 text-2xs text-muted">
            <input
              type="checkbox"
              checked={retriesOnly}
              onChange={(event) => setRetriesOnly(event.target.checked)}
              className="h-3.5 w-3.5 accent-[rgb(var(--accent))]"
            />
            Retries only
          </label>
        </div>

        {counts.total === 0 ? (
          <div className="p-4">
            <EmptyState
              compact
              icon={<ListChecks className="h-4 w-4" />}
              title="No results reported"
              description={
                active
                  ? "This run is still active. Results will appear here as attempts complete."
                  : "The run completed without reporting any test results."
              }
            />
          </div>
        ) : visibleGroups.length === 0 ? (
          <div className="p-4">
            <EmptyState
              compact
              icon={<CheckCircle2 className="h-4 w-4" />}
              title="No results match this filter"
              description="Change or clear the result filter."
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setFilter("all");
                    setRetriesOnly(false);
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          </div>
        ) : (
          <TableWrap>
            <THead>
              <TR>
                <TH>Test</TH>
                <TH>Attempt</TH>
                <TH>Status</TH>
                <TH className="text-right">Duration</TH>
                <TH>Failure</TH>
                <TH className="text-right">Evidence</TH>
                <TH className="text-right" />
              </TR>
            </THead>
            <TBody>
              {visibleGroups.map((group) =>
                group.attempts.map((result, attemptIndex) => {
                  const retry = !result.first_attempt || result.attempt > 1;
                  const shots = allScreenshots(result);
                  return (
                    <TR
                      key={result.id}
                      tabIndex={0}
                      className={cn(
                        "cursor-pointer hover:bg-surface-2/50 focus-visible:bg-surface-2/70",
                        attemptIndex > 0 && "bg-warning-soft/10",
                      )}
                      onClick={() => setActiveResult(result)}
                      onKeyDown={(event) => {
                        if (
                          event.target === event.currentTarget &&
                          (event.key === "Enter" || event.key === " ")
                        ) {
                          event.preventDefault();
                          setActiveResult(result);
                        }
                      }}
                    >
                      <TD className="max-w-[320px]">
                        <span className="flex items-start gap-2">
                          {attemptIndex > 0 ? (
                            <span className="mt-0.5 font-mono text-2xs text-faint" aria-hidden="true">
                              ↳
                            </span>
                          ) : null}
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-2xs text-accent">
                                {result.test_key}
                              </span>
                              {retry ? <Badge variant="warning">Retry</Badge> : null}
                            </span>
                            <span className="line-clamp-2 text-xs font-medium">
                              {result.title}
                            </span>
                          </span>
                        </span>
                      </TD>
                      <TD>
                        <span className="flex flex-col gap-1">
                          <span className="text-2xs tabular text-muted">
                            Attempt {result.attempt}
                          </span>
                          {!result.first_attempt ? (
                            <Badge variant="warning">Not first attempt</Badge>
                          ) : null}
                        </span>
                      </TD>
                      <TD>
                        <StatusBadge status={result.status} />
                      </TD>
                      <TD className="text-right tabular text-xs">
                        {formatDuration(result.duration_ms)}
                      </TD>
                      <TD className="max-w-[240px]">
                        {result.failure_category || result.failure_summary ? (
                          <span>
                            <span className="block text-2xs font-medium text-danger">
                              {result.failure_category || "Failure"}
                            </span>
                            <span className="line-clamp-2 text-2xs text-muted">
                              {result.failure_summary || ""}
                            </span>
                          </span>
                        ) : (
                          <span className="text-2xs text-faint">None</span>
                        )}
                      </TD>
                      <TD className="text-right">
                        <span className="inline-flex items-center gap-1 text-2xs text-muted">
                          <Camera className="h-3 w-3" aria-hidden="true" />
                          {formatCount(shots.length)}
                        </span>
                      </TD>
                      <TD className="text-right">
                        <ChevronRight className="inline h-3.5 w-3.5 text-faint" aria-hidden="true" />
                      </TD>
                    </TR>
                  );
                }),
              )}
            </TBody>
          </TableWrap>
        )}
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Reported summary"
            description="Key/value summary exactly as returned by the run endpoint."
          />
          <CardBody>
            {summaryEntries.length ? (
              <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                {summaryEntries.map(([key, value]) => (
                  <div key={key} className="min-w-0">
                    <dt className="text-2xs uppercase tracking-wide text-muted">
                      {humanize(key)}
                    </dt>
                    <dd className="mt-0.5 break-words text-xs">{formatValue(value)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-xs text-muted">
                No summary was reported. Metrics are derived from the results table above.
              </p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="Run metadata"
            description="Environment and capture details from the execution."
          />
          <CardBody>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Meta label="Run ID" value={String(run.id)} />
              <Meta label="Project ID" value={String(run.project_id)} />
              <Meta label="App version" value={run.app_version || null} />
              <Meta label="Scheduled" value={run.scheduled ? "Yes" : "No"} />
              <Meta label="Started" value={run.started_at ? formatDate(run.started_at) : null} />
              <Meta label="Finished" value={run.finished_at ? formatDate(run.finished_at) : null} />
              {Object.entries(run.device ?? {}).map(([key, value]) => (
                <Meta key={key} label={humanize(key)} value={formatValue(value)} />
              ))}
            </dl>
          </CardBody>
        </Card>
      </div>

      <ResultEvidenceDialog
        result={activeResult}
        onClose={() => setActiveResult(null)}
        onOpenScreenshot={(path, alt) => setLightbox({ path, alt })}
      />

      <Dialog
        open={lightbox !== null}
        onClose={() => setLightbox(null)}
        title="Evidence screenshot"
        description={lightbox?.alt}
        widthClass="max-w-4xl"
        footer={
          <Button variant="secondary" onClick={() => setLightbox(null)}>
            Close
          </Button>
        }
      >
        {lightbox ? (
          <EvidenceImage
            path={lightbox.path}
            alt={lightbox.alt}
            className="w-full"
            imgClassName="object-contain"
          />
        ) : null}
      </Dialog>
    </div>
  );
}

function RunStat({
  label,
  value,
  footer,
  icon,
  nullReason,
  tone = "default",
  isText = false,
}: {
  label: string;
  value: number | string | null;
  footer: string;
  icon: ReactNode;
  nullReason?: string;
  tone?: "default" | "warning" | "danger";
  isText?: boolean;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3.5 shadow-panel">
      <p className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wide text-muted">
        {icon}
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-xl font-semibold tabular",
          tone === "warning" ? "text-warning" : tone === "danger" ? "text-danger" : "text-fg",
        )}
      >
        {value === null || value === undefined ? (
          <Dash reason={nullReason ?? "Not reported."} />
        ) : isText || typeof value === "string" ? (
          value
        ) : (
          formatCount(value)
        )}
      </p>
      <p className="mt-0.5 text-2xs text-muted">{footer}</p>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-2xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-xs">{value || <Dash reason="Not reported." />}</dd>
    </div>
  );
}

function ResultEvidenceDialog({
  result,
  onClose,
  onOpenScreenshot,
}: {
  result: Result | null;
  onClose: () => void;
  onOpenScreenshot: (path: string, alt: string) => void;
}) {
  if (!result) return null;
  const shots = allScreenshots(result);
  return (
    <Dialog
      open={result !== null}
      onClose={onClose}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-accent">{result.test_key}</span>
          {result.title}
        </span>
      }
      description={`Attempt ${result.attempt} · ${formatDuration(result.duration_ms)} · ${
        result.first_attempt ? "first attempt" : "retry attempt"
      }`}
      widthClass="max-w-3xl"
      side="right"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={result.status} />
          <Badge variant="outline">Attempt {result.attempt}</Badge>
          {!result.first_attempt ? <Badge variant="warning">Not first attempt</Badge> : null}
          {result.status === "passed_after_retry" ? (
            <Badge variant="success">
              <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
              Passed after retry
            </Badge>
          ) : null}
          <Badge variant="outline" className="gap-1">
            <Timer className="h-2.5 w-2.5" aria-hidden="true" />
            {formatDuration(result.duration_ms)}
          </Badge>
        </div>

        {result.failure_category || result.failure_summary ? (
          <div className="rounded-lg border border-danger/30 bg-danger-soft/40 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide text-danger">
              <FileWarning className="h-3 w-3" aria-hidden="true" />
              {result.failure_category || "Failure"}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-muted">
              {result.failure_summary || "No failure summary provided."}
            </p>
          </div>
        ) : null}

        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
            <Camera className="h-3 w-3" aria-hidden="true" />
            Captured evidence ({formatCount(shots.length)})
          </h3>
          {shots.length ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {shots.map((path, index) => (
                <EvidenceImage
                  key={`${path}-${index}`}
                  path={path}
                  alt={`Evidence screenshot ${index + 1} for ${result.test_key}`}
                  className="aspect-video"
                  onOpen={() =>
                    onOpenScreenshot(path, `Evidence screenshot ${index + 1} for ${result.test_key}`)
                  }
                />
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-line px-3 py-3 text-xs text-muted">
              <ImageIcon className="mr-1 inline h-3 w-3" aria-hidden="true" />
              No screenshots were recorded for this attempt.
            </p>
          )}
        </section>

        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
            <ListChecks className="h-3 w-3" aria-hidden="true" />
            Step evidence
          </h3>
          {result.steps?.length ? (
            <ol className="space-y-2">
              {result.steps.map((step) => (
                <StepCard
                  key={step.index}
                  step={step}
                  testKey={result.test_key}
                  onOpenScreenshot={onOpenScreenshot}
                />
              ))}
            </ol>
          ) : (
            <p className="rounded-lg border border-dashed border-line px-3 py-3 text-xs text-muted">
              No per-step evidence was returned for this attempt.
            </p>
          )}
        </section>
      </div>
    </Dialog>
  );
}

function StepCard({
  step,
  testKey,
  onOpenScreenshot,
}: {
  step: ResultStep;
  testKey: string;
  onOpenScreenshot: (path: string, alt: string) => void;
}) {
  return (
    <li className="rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <span className="flex h-5 w-5 items-center justify-center rounded bg-surface-2 text-2xs font-medium tabular text-muted">
          {step.index}
        </span>
        <span className="text-xs font-medium">{step.action}</span>
        <span className="ml-auto">
          <StatusBadge status={step.status} dot={false} />
        </span>
      </div>
      <div className="space-y-2 px-3 py-2.5">
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted">Expected</p>
            <p className="mt-0.5 whitespace-pre-wrap text-xs leading-5 text-fg">
              {step.expected || <Dash reason="No expectation recorded for this step." />}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted">Actual</p>
            <p className="mt-0.5 whitespace-pre-wrap text-xs leading-5 text-muted">
              {step.actual || <Dash reason="No actual value recorded for this step." />}
            </p>
          </div>
        </div>
        {step.log ? (
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-2xs text-muted hover:text-fg">
              <Terminal className="h-3 w-3" aria-hidden="true" />
              Console / log
              <ChevronRight
                className="h-3 w-3 transition-transform group-open:rotate-90"
                aria-hidden="true"
              />
            </summary>
            <pre className="mt-1.5 max-h-52 overflow-auto rounded-md border border-line bg-surface-2 p-2 font-mono text-2xs leading-5 text-fg">
              {step.log}
            </pre>
          </details>
        ) : null}
        {step.screenshot_path ? (
          <EvidenceImage
            path={step.screenshot_path}
            alt={`Step ${step.index} screenshot for ${testKey}`}
            className="max-w-[220px]"
            imgClassName="aspect-video object-cover"
            onOpen={() =>
              onOpenScreenshot(step.screenshot_path as string, `Step ${step.index} screenshot for ${testKey}`)
            }
          />
        ) : null}
      </div>
    </li>
  );
}
