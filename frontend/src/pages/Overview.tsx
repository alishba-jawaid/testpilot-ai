import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bug,
  CheckCircle2,
  CircleDot,
  FlaskConical,
  FolderKanban,
  Gauge,
  Layers,
  Percent,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Timer,
  TrendingUp,
  Workflow,
} from "lucide-react";
import {
  githubishError,
  useDefects,
  useMetrics,
  useProjects,
  useRuns,
} from "@/lib/hooks";
import { useSelectedProject } from "@/lib/project";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import {
  computeDuration,
  formatCount,
  formatDate,
  formatDuration,
  formatRate,
  humanize,
} from "@/lib/format";
import { flakyCandidates, resultPassRate, resultCounts, sortRunsByStarted } from "@/lib/runs";
import type { Defect, Metrics, Project } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { MetricCard } from "@/components/MetricCard";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  TableWrap,
  THead,
  TBody,
  TR,
  TH,
  TD,
} from "@/components/ui/Table";
import { TableSkeleton, MetricGridSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Dash, Tooltip } from "@/components/ui/Tooltip";
import { PassRateTrend } from "@/components/charts/PassRateTrend";
import { SeverityDistribution } from "@/components/charts/SeverityDistribution";

function ReadinessCard({ metrics }: { metrics: Metrics | null | undefined }) {
  const status = metrics?.release_readiness?.status ?? null;
  const reasons = metrics?.release_readiness?.reasons ?? [];
  const tone =
    status === "ready" ? "success" : status === "at_risk" ? "warning" : status === "not_ready" ? "danger" : "default";

  return (
    <div className="flex min-w-0 flex-col justify-between rounded-xl border border-line bg-surface p-4 shadow-panel">
      <div className="flex items-center justify-between gap-2">
        <span className="text-2xs font-medium uppercase tracking-wide text-muted">
          Release readiness
        </span>
        <ShieldCheck className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
      </div>
      <div
        className={
          tone === "success"
            ? "mt-2 text-xl font-semibold leading-8"
            : tone === "warning"
              ? "mt-2 text-xl font-semibold leading-8 text-warning"
              : tone === "danger"
                ? "mt-2 text-xl font-semibold leading-8 text-danger"
                : "mt-2 text-xl font-semibold leading-8"
        }
      >
        {status ? <StatusBadge status={status} className="px-2 py-1 text-xs" /> : <Dash reason="No readiness evaluation returned." />}
      </div>
      <div className="mt-1.5 min-h-4 text-2xs leading-4 text-muted">
        {reasons.length > 0 ? (
          <Tooltip
            content={
              <ul className="list-disc space-y-1 pl-3">
                {reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            }
          >
            <span className="cursor-help border-b border-dotted border-faint">
              {reasons.length} blocking reason{reasons.length === 1 ? "" : "s"}
            </span>
          </Tooltip>
        ) : status ? (
          "No blocking reasons reported."
        ) : (
          "Evaluation unavailable."
        )}
      </div>
    </div>
  );
}

function ProjectMetrics({ project }: { project: Project }) {
  const metricsQuery = useMetrics(project.id);
  const defectsQuery = useDefects(project.id);
  const runsQuery = useRuns(project.id);
  const metrics = metricsQuery.data;

  const confirmedDefects = defectsQuery.data
    ? defectsQuery.data.filter((defect: Defect) => defect.adjudication === "confirmed").length
    : undefined;
  const flaky = runsQuery.data ? flakyCandidates(runsQuery.data).size : undefined;
  const recentRuns = runsQuery.data ? sortRunsByStarted(runsQuery.data).slice(0, 5) : [];

  if (metricsQuery.isLoading) {
    return <MetricGridSkeleton count={8} />;
  }
  if (metricsQuery.isError) {
    return (
      <ErrorState
        title="Could not load project metrics"
        message={githubishError(metricsQuery.error)}
        onRetry={() => void metricsQuery.refetch()}
      />
    );
  }
  if (!metrics) {
    return (
      <EmptyState
        icon={<Gauge className="h-4 w-4" />}
        title="No metrics available"
        description="The API returned no overview payload for this project yet. Run a workflow or seed the demo project to populate metrics."
        action={
          <Link
            to={`/projects/${project.id}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-xs font-medium hover:bg-surface-2"
          >
            Open project
          </Link>
        }
      />
    );
  }

  const readiness = metrics.release_readiness?.status;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total tests"
          value={metrics.counts?.total_tests}
          footer={
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3 w-3 text-success" aria-hidden="true" />
              {formatCount(metrics.counts?.passed)} passed ·{" "}
              {formatCount(metrics.counts?.failed)} failed
            </span>
          }
          hint="Total test cases currently defined for this project."
          icon={<FlaskConical className="h-3.5 w-3.5" />}
        />
        <MetricCard
          label="Pass rate"
          value={metrics.pass_rate}
          format="rate"
          hint="Passed results divided by executed results. Skipped and not-run results are excluded from the denominator."
          footer={`${formatCount(metrics.counts?.passed)} passed · ${formatCount(metrics.counts?.failed)} failed`}
          nullReason="No executed results yet — pass rate needs a denominator."
          icon={<Percent className="h-3.5 w-3.5" />}
        />
        <MetricCard
          label="First-attempt rate"
          value={metrics.first_attempt_pass_rate}
          format="rate"
          hint="Share of executed tests that passed on their first attempt, before any retry."
          footer="Excludes retried attempts"
          nullReason="No first-attempt results yet."
          icon={<RotateCcw className="h-3.5 w-3.5" />}
        />
        <MetricCard
          label="Requirements coverage"
          value={metrics.requirements_coverage}
          format="rate"
          hint="Requirements with at least one linked test, divided by all captured requirements."
          footer={`${formatCount(metrics.counts?.requirements)} requirements tracked`}
          nullReason="No requirements captured yet."
          icon={<Layers className="h-3.5 w-3.5" />}
        />
        <MetricCard
          label="Automation coverage"
          value={metrics.automation_coverage}
          format="rate"
          hint="Tests marked automation-feasible divided by total tests."
          footer={`${formatCount(metrics.counts?.total_tests)} total tests in scope`}
          nullReason="No tests captured yet."
          icon={<Workflow className="h-3.5 w-3.5" />}
        />
        <MetricCard
          label="Confirmed defects"
          value={defectsQuery.isLoading ? undefined : confirmedDefects}
          hint="Defects a human has explicitly confirmed through adjudication."
          footer={
            metrics.counts
              ? `${formatCount(metrics.counts.defects_open)} open · ${formatCount(metrics.counts.defects_critical)} critical`
              : undefined
          }
          nullReason={
            defectsQuery.isLoading
              ? "Loading defect adjudications."
              : "No defect adjudications returned."
          }
          tone={metrics.counts?.defects_critical ? "danger" : "default"}
          icon={<Bug className="h-3.5 w-3.5" />}
        />
        <MetricCard
          label="Flaky candidates"
          value={runsQuery.isLoading ? undefined : flaky}
          hint="Tests with retries, a non-first attempt, or a passed-after-retry result in recent runs. Candidates still need human review."
          footer={
            metrics.flake_rate !== null
              ? `Flake rate ${formatRate(metrics.flake_rate)}`
              : "Retry signals from recent runs"
          }
          nullReason={
            runsQuery.isLoading ? "Loading run history." : "No run history returned."
          }
          tone={flaky && flaky > 0 ? "warning" : "default"}
          icon={<AlertTriangle className="h-3.5 w-3.5" />}
        />
        <ReadinessCard metrics={metrics} />
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader
            title="Pass-rate trend"
            description="Executed results over the reported intervals. Hover a point for the exact rate."
            actions={
              <Badge variant="outline" className="tabular">
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
                {metrics.trend?.length ?? 0} intervals
              </Badge>
            }
          />
          <CardBody className="px-2 pb-2 pt-3">
            <PassRateTrend trend={metrics.trend} />
          </CardBody>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader
            title="Severity distribution"
            description="Open defects by severity, as reported by the API."
            actions={
              <Badge variant={readiness === "ready" ? "success" : readiness ? "warning" : "outline"}>
                <CircleDot className="h-3 w-3" aria-hidden="true" />
                {humanize(readiness)}
              </Badge>
            }
          />
          <CardBody className="px-2 pb-2 pt-3">
            <SeverityDistribution distribution={metrics.severity_distribution} />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Quality signals"
          description="Secondary metrics are shown with their denominators in mind. An em dash means undefined — not zero."
          actions={
            <span className="hidden items-center gap-1 text-2xs text-muted sm:flex">
              <Timer className="h-3 w-3" aria-hidden="true" />
              Avg test {formatDuration(metrics.avg_duration_ms)}
            </span>
          }
        />
        <CardBody className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricCard
            label="Precision"
            value={metrics.precision}
            format="rate"
            hint="Share of adjudicated defect reports that were confirmed rather than rejected or duplicated."
            footer={metrics.precision === null ? "No reports adjudicated yet" : "Across adjudicated reports"}
            nullReason="No reports adjudicated yet — precision needs reviewed defect reports."
            className="shadow-none"
          />
          <MetricCard
            label="Recall"
            value={metrics.recall}
            format="rate"
            hint="Share of known defects that the generated defect reports identified."
            footer={metrics.recall === null ? "No defect ground truth reported" : "Against reported defects"}
            nullReason="Recall needs adjudicated reports and ground truth."
            className="shadow-none"
          />
          <MetricCard
            label="Execution coverage"
            value={metrics.requirements_execution_coverage}
            format="rate"
            hint="Requirements with at least one executed test, divided by all requirements."
            footer="Requirements with executed tests"
            nullReason="No requirements captured yet."
            className="shadow-none"
          />
          <MetricCard
            label="Completion rate"
            value={metrics.completion_rate}
            format="rate"
            hint="Executed results divided by all scheduled results."
            footer={`${formatCount(metrics.counts?.not_run)} not run · ${formatCount(metrics.counts?.skipped)} skipped`}
            nullReason="No scheduled results yet."
            className="shadow-none"
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Recent runs"
          description="The five most recent executions. Active runs refresh automatically."
          actions={
            <Link
              to={`/projects/${project.id}/executions`}
              className="inline-flex items-center gap-1 text-2xs font-medium text-accent hover:underline"
            >
              View all executions
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          }
        />
        {runsQuery.isLoading ? (
          <TableSkeleton rows={3} cols={5} />
        ) : runsQuery.isError ? (
          <div className="p-4">
            <ErrorState
              compact
              title="Could not load runs"
              message={githubishError(runsQuery.error)}
              onRetry={() => void runsQuery.refetch()}
            />
          </div>
        ) : recentRuns.length === 0 ? (
          <div className="p-4">
            <EmptyState
              compact
              icon={<Activity className="h-4 w-4" />}
              title="No runs yet"
              description="Trigger a workflow from the project page to generate and execute tests. Results will appear here."
              action={
                <Link
                  to={`/projects/${project.id}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-xs font-medium hover:bg-surface-2"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Open project
                </Link>
              }
            />
          </div>
        ) : (
          <TableWrap>
            <THead>
              <TR>
                <TH>Run</TH>
                <TH>Status</TH>
                <TH className="text-right">Results</TH>
                <TH className="text-right">Pass rate</TH>
                <TH>Started</TH>
                <TH className="text-right">Duration</TH>
              </TR>
            </THead>
            <TBody>
              {recentRuns.map((run) => {
                const counts = resultCounts(run.results ?? []);
                return (
                  <TR key={run.id} className="hover:bg-surface-2/50">
                    <TD>
                      <Link
                        to={`/projects/${project.id}/executions/${run.id}`}
                        className="font-medium text-fg hover:text-accent"
                      >
                        Run #{run.id}
                      </Link>
                      <span className="ml-2 font-mono text-2xs text-muted">
                        v{run.app_version || "—"}
                      </span>
                    </TD>
                    <TD>
                      <StatusBadge status={run.status} />
                    </TD>
                    <TD className="text-right tabular text-xs">{formatCount(counts.total)}</TD>
                    <TD className="text-right tabular text-xs">
                      {resultPassRate(run.results ?? []) === null ? (
                        <Dash reason="No executed results in this run." />
                      ) : (
                        formatRate(resultPassRate(run.results ?? []))
                      )}
                    </TD>
                    <TD className="whitespace-nowrap text-xs text-muted">
                      {formatDate(run.started_at)}
                    </TD>
                    <TD className="text-right tabular text-xs text-muted">
                      {formatDuration(computeDuration(run.started_at, run.finished_at))}
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}

export function OverviewPage() {
  useDocumentTitle("Overview");
  const { data: projects, isLoading } = useProjects();
  const { projectId } = useSelectedProject();
  const project = projects?.find((item) => item.id === projectId);

  if (isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Overview" description="Loading workspace…" />
        <MetricGridSkeleton count={8} />
        <TableSkeleton rows={4} cols={5} />
      </div>
    );
  }

  if (!projects?.length) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Overview"
          description="A calm place to see test coverage, execution health, and release readiness."
        />
        <EmptyState
          icon={<FolderKanban className="h-4 w-4" />}
          title="No workspace data yet"
          description="Create a project or seed the demo project to populate requirements, generated tests, runs, and defects. Nothing is mocked — this dashboard only shows what the API returns."
          action={
            <Link
              to="/projects"
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-xs font-medium text-accent-fg hover:opacity-90"
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              Go to Projects to seed demo data
            </Link>
          }
        />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Overview"
          description="Select a project in the sidebar to see its QA health."
        />
        <EmptyState
          icon={<FolderKanban className="h-4 w-4" />}
          title="Select a project"
          description="Metrics, runs, and defects are scoped to one project. Pick one from the project switcher in the sidebar."
          action={
            <Link
              to="/projects"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-xs font-medium hover:bg-surface-2"
            >
              Browse projects
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Overview"
        description={
          <>
            QA health for <span className="font-medium text-fg">{project.name}</span>. All
            values come from the project metrics endpoint; undefined denominators render as an
            em dash.
          </>
        }
        meta={
          <>
            <Badge variant="outline" className="font-mono">
              {project.platform}
            </Badge>
            <span className="text-2xs text-muted">v{project.app_version || "—"}</span>
            {project.archived ? <StatusBadge status="archived" /> : null}
          </>
        }
        actions={
          <>
            <Link
              to={`/projects/${project.id}/tests`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-medium hover:bg-surface-2"
            >
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              Browse tests
            </Link>
            <Link
              to={`/projects/${project.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:opacity-90"
            >
              <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
              Project overview
            </Link>
          </>
        }
      />
      <ProjectMetrics project={project} />
    </div>
  );
}
