import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Bug,
  FlaskConical,
  PlayCircle,
  RadarIcon,
  Smartphone,
  Sparkles,
  Workflow as WorkflowIcon,
} from "lucide-react";
import type { Workflow } from "@/lib/types";
import { githubishError, useProject, useRuns } from "@/lib/hooks";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { computeDuration, formatCount, formatDate, formatDuration, formatRate } from "@/lib/format";
import { resultPassRate, sortRunsByStarted } from "@/lib/runs";
import {
  clearActiveWorkflowId,
  readActiveWorkflowId,
  storeActiveWorkflowId,
} from "@/lib/workflowStorage";
import { useSelectedProject } from "@/lib/project";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge, StatusBadge } from "@/components/ui/StatusBadge";
import { Skeleton, TableSkeleton } from "@/components/ui/Skeleton";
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
import { RunWorkflowDialog } from "@/components/workflow/RunWorkflowDialog";
import { WorkflowConsole } from "@/components/workflow/WorkflowConsole";

export function ProjectDetailPage() {
  const { id } = useParams();
  const projectId = Number(id);
  const validId = Number.isInteger(projectId) && projectId > 0;
  const navigate = useNavigate();
  const { setProjectId } = useSelectedProject();
  const projectQuery = useProject(validId ? projectId : null);
  const project = projectQuery.data;
  useDocumentTitle(project?.name ?? "Project");

  const [workflowOpen, setWorkflowOpen] = useState(false);
  const [workflowId, setWorkflowId] = useState<number | null>(() =>
    validId ? readActiveWorkflowId(projectId) : null,
  );
  const [workflowNotice, setWorkflowNotice] = useState<string | null>(null);

  const runsQuery = useRuns(validId ? projectId : null);
  const runs = runsQuery.data ? sortRunsByStarted(runsQuery.data).slice(0, 8) : [];

  useEffect(() => {
    if (validId) setWorkflowId(readActiveWorkflowId(projectId));
  }, [projectId, validId]);

  const handleWorkflowCreated = useCallback(
    (workflow: Workflow) => {
      storeActiveWorkflowId(projectId, workflow.id);
      setWorkflowId(workflow.id);
      setWorkflowOpen(false);
      setWorkflowNotice(
        `Workflow #${workflow.id} is ${workflow.status}. Status refreshes every 2 seconds while active.`,
      );
    },
    [projectId],
  );

  if (!validId) {
    return (
      <ErrorState
        title="Invalid project"
        message="The project identifier in this URL is not valid."
        onRetry={() => navigate("/projects")}
      />
    );
  }

  if (projectQuery.isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <div className="grid gap-3 md:grid-cols-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
        <TableSkeleton rows={3} cols={5} />
      </div>
    );
  }

  if (projectQuery.isError || !project) {
    return (
      <ErrorState
        title="Project not found"
        message={githubishError(projectQuery.error)}
        onRetry={() => void projectQuery.refetch()}
      />
    );
  }

  function openWorkflow() {
    setWorkflowNotice(null);
    setWorkflowOpen(true);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={project.name}
        description={project.description || "No project description provided."}
        meta={
          <>
            <Badge variant="outline" className="font-mono">
              {project.slug}
            </Badge>
            <Badge variant="neutral" className="gap-1">
              {project.platform === "android" ? (
                <Smartphone className="h-3 w-3" aria-hidden="true" />
              ) : (
                <RadarIcon className="h-3 w-3" aria-hidden="true" />
              )}
              {project.platform}
            </Badge>
            <span className="text-2xs tabular text-muted">v{project.app_version || "—"}</span>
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
            <Button variant="primary" onClick={openWorkflow}>
              <WorkflowIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Run workflow
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <ProjectStat
          label="Requirements"
          value={project.counts?.requirements}
          to={`/projects/${project.id}/requirements`}
          icon={<Boxes className="h-3.5 w-3.5" aria-hidden="true" />}
        />
        <ProjectStat
          label="Test cases"
          value={project.counts?.tests}
          to={`/projects/${project.id}/tests`}
          icon={<FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />}
        />
        <ProjectStat
          label="Defects"
          value={project.counts?.defects}
          to={`/projects/${project.id}/defects`}
          icon={<Bug className="h-3.5 w-3.5" aria-hidden="true" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Project details"
            description="Metadata used by exploration, test generation, and execution."
          />
          <CardBody className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <Detail label="Project ID" value={String(project.id)} mono />
            <Detail label="Slug" value={project.slug} mono />
            <Detail label="Platform" value={project.platform} />
            <Detail label="App version" value={project.app_version || null} />
            <Detail
              label="Package name"
              value={project.package_name || null}
              mono
              hint={project.platform === "android" ? "Android application id." : undefined}
            />
            <Detail label="Archived" value={project.archived ? "Yes" : "No"} />
            <div className="sm:col-span-2">
              <p className="text-2xs font-medium uppercase tracking-wide text-muted">
                Target URL
              </p>
              {project.target_url ? (
                /^https?:\/\//i.test(project.target_url) ? (
                  <a
                    href={project.target_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 inline-flex items-center gap-1 break-all font-mono text-xs text-accent hover:underline"
                  >
                    {project.target_url}
                    <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <p className="mt-0.5 break-all font-mono text-xs">{project.target_url}</p>
                )
              ) : (
                <p className="mt-0.5">
                  <Dash reason="No target URL configured." />
                </p>
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title={
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                Automation workflow
              </span>
            }
          />
          <CardBody className="flex h-[calc(100%-49px)] flex-col justify-between gap-4">
            <div className="space-y-2.5 text-xs leading-5 text-muted">
              <p>
                Explore the target, map screens, generate requirements and edge cases, write
                tests, then execute them with evidence capture.
              </p>
              <ul className="space-y-1.5">
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1 w-1 rounded-full bg-accent" aria-hidden="true" />
                  Pauses for your review unless auto-approve is enabled.
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1 w-1 rounded-full bg-accent" aria-hidden="true" />
                  Live node timeline, token usage, and pause/cancel controls.
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1.5 h-1 w-1 rounded-full bg-accent" aria-hidden="true" />
                  Keeps an audit trail of your approvals.
                </li>
              </ul>
            </div>
            <Button variant="primary" className="w-full" onClick={openWorkflow}>
              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Run workflow for this project
            </Button>
          </CardBody>
        </Card>
      </div>

      {workflowNotice ? (
        <div
          aria-live="polite"
          className="rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-xs text-accent"
        >
          {workflowNotice}
        </div>
      ) : null}

      {workflowId ? (
        <WorkflowConsole
          projectId={project.id}
          workflowId={workflowId}
          onDismiss={() => {
            clearActiveWorkflowId(project.id);
            setWorkflowId(null);
          }}
        />
      ) : null}

      <Card>
        <CardHeader
          title="Recent runs"
          description="Executions are scoped to this project. Open a run for results and evidence."
          actions={
            <Link
              to={`/projects/${project.id}/executions`}
              className="inline-flex items-center gap-1 text-2xs font-medium text-accent hover:underline"
            >
              All executions
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          }
        />
        {runsQuery.isLoading ? (
          <TableSkeleton rows={4} cols={6} />
        ) : runsQuery.isError ? (
          <div className="p-4">
            <ErrorState
              compact
              title="Could not load runs"
              message={githubishError(runsQuery.error)}
              onRetry={() => void runsQuery.refetch()}
            />
          </div>
        ) : runs.length === 0 ? (
          <div className="p-4">
            <EmptyState
              compact
              icon={<Activity className="h-4 w-4" />}
              title="No executions yet"
              description="Start a workflow above. When it reaches execution, runs and per-step evidence will be listed here."
            />
          </div>
        ) : (
          <TableWrap>
            <THead>
              <TR>
                <TH>Run</TH>
                <TH>Status</TH>
                <TH>Scheduled</TH>
                <TH className="text-right">Results</TH>
                <TH className="text-right">Pass rate</TH>
                <TH>Started</TH>
                <TH className="text-right">Duration</TH>
              </TR>
            </THead>
            <TBody>
              {runs.map((run) => (
                <TR key={run.id} className="hover:bg-surface-2/50">
                  <TD>
                    <Link
                      to={`/projects/${project.id}/executions/${run.id}`}
                      className="font-medium hover:text-accent"
                    >
                      Run #{run.id}
                    </Link>
                  </TD>
                  <TD>
                    <StatusBadge status={run.status} />
                  </TD>
                  <TD className="text-xs text-muted">{run.scheduled ? "Scheduled" : "Ad hoc"}</TD>
                  <TD className="text-right tabular text-xs">
                    {formatCount(run.results?.length)}
                  </TD>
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
              ))}
            </TBody>
          </TableWrap>
        )}
      </Card>

      <RunWorkflowDialog
        projectId={project.id}
        open={workflowOpen}
        onClose={() => setWorkflowOpen(false)}
        onCreated={handleWorkflowCreated}
      />
    </div>
  );
}

function ProjectStat({
  label,
  value,
  to,
  icon,
}: {
  label: string;
  value: number | null | undefined;
  to: string;
  icon: ReactNode;
}) {
  return (
    <Link
      to={to}
      className="group flex items-center justify-between rounded-xl border border-line bg-surface p-3.5 shadow-panel transition-colors hover:border-line-strong"
    >
      <div>
        <p className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wide text-muted">
          {icon}
          {label}
        </p>
        <p className="mt-1 text-xl font-semibold tabular">
          {value === null || value === undefined ? <Dash /> : formatCount(value)}
        </p>
      </div>
      <ArrowUpRight
        className="h-4 w-4 text-faint transition-colors group-hover:text-accent"
        aria-hidden="true"
      />
    </Link>
  );
}

function Detail({
  label,
  value,
  mono = false,
  hint,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
  hint?: string;
}) {
  return (
    <div>
      <p className="text-2xs font-medium uppercase tracking-wide text-muted" title={hint}>
        {label}
      </p>
      <p className={mono ? "mt-0.5 break-all font-mono text-xs" : "mt-0.5 text-xs font-medium"}>
        {value ? value : <Dash reason={`No ${label.toLowerCase()} provided.`} />}
      </p>
    </div>
  );
}
