import { useEffect, useMemo, useState } from "react";
import {
  Ban,
  Check,
  CircleDot,
  Clock,
  Pause,
  Play,
  RotateCw,
  ThumbsDown,
  ThumbsUp,
  Users,
  Workflow as WorkflowIcon,
  X,
} from "lucide-react";
import type { Test, Workflow } from "@/lib/types";
import {
  githubishError,
  useApproveWorkflow,
  useTests,
  useWorkflow,
  useWorkflowAction,
} from "@/lib/hooks";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge, RiskBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { InlineError } from "@/components/ui/ErrorState";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatCount, formatDate, formatDuration, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";

type Decision = "approve" | "reject";

function nodeTone(status: string): string {
  const normalized = status.toLowerCase();
  if (["completed", "success", "passed", "succeeded", "approved"].includes(normalized))
    return "border-success bg-success";
  if (["failed", "error", "rejected"].includes(normalized)) return "border-danger bg-danger";
  if (["running", "started", "in_progress"].includes(normalized))
    return "border-accent bg-accent";
  if (["paused", "waiting", "awaiting_approval", "blocked"].includes(normalized))
    return "border-warning bg-warning";
  return "border-line-strong bg-surface-3";
}

function NodeTimeline({ workflow }: { workflow: Workflow }) {
  if (!workflow.node_runs?.length) {
    return (
      <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
        No node runs reported yet. This panel refreshes every 2 seconds while the workflow is
        active.
      </p>
    );
  }
  return (
    <ol className="relative space-y-0">
      {workflow.node_runs.map((node, index) => (
        <li key={`${node.node}-${index}`} className="relative flex gap-3 pb-4 last:pb-0">
          {index < workflow.node_runs.length - 1 ? (
            <span
              className="absolute left-[5px] top-3 h-full w-px bg-line"
              aria-hidden="true"
            />
          ) : null}
          <span
            className={cn(
              "relative z-10 mt-1 h-2.5 w-2.5 shrink-0 rounded-full border-2",
              nodeTone(node.status),
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-medium text-fg">{node.node}</span>
              <StatusBadge status={node.status} dot={false} />
              {workflow.current_node === node.node && !workflow.finished_at ? (
                <Badge variant="accent" className="gap-1">
                  <CircleDot className="h-2.5 w-2.5" aria-hidden="true" />
                  Current
                </Badge>
              ) : null}
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-2xs text-muted">
              <span className="inline-flex items-center gap-1 tabular">
                <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                {formatDuration(node.duration_ms)}
              </span>
              <span className="tabular">{formatCount(node.tokens)} tokens</span>
            </p>
            {node.error ? (
              <p className="mt-1 rounded border border-danger/20 bg-danger-soft/50 px-2 py-1 font-mono text-2xs text-danger">
                {node.error}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

function ApprovalPanel({
  projectId,
  workflow,
}: {
  projectId: number;
  workflow: Workflow;
}) {
  const testsQuery = useTests(projectId, { review_status: "draft" });
  const approve = useApproveWorkflow(projectId);
  const [decisions, setDecisions] = useState<Record<number, Decision>>({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const drafts = testsQuery.data ?? [];
  const counts = useMemo(() => {
    const values = Object.values(decisions);
    return {
      approve: values.filter((value) => value === "approve").length,
      reject: values.filter((value) => value === "reject").length,
    };
  }, [decisions]);

  function setDecision(testId: number, decision: Decision) {
    setSubmitted(false);
    setDecisions((current) => {
      const next = { ...current };
      if (next[testId] === decision) delete next[testId];
      else next[testId] = decision;
      return next;
    });
  }

  function decideAll(decision: Decision) {
    setSubmitted(false);
    const next: Record<number, Decision> = {};
    for (const test of drafts) next[test.id] = decision;
    setDecisions(next);
  }

  async function submit() {
    setError(null);
    const payload = Object.entries(decisions).map(([testId, decision]) => ({
      test_id: Number(testId),
      decision,
    }));
    if (payload.length === 0) {
      setError("Record at least one decision before submitting.");
      return;
    }
    try {
      await approve.mutateAsync({ id: workflow.id, decisions: payload });
      setSubmitted(true);
      setDecisions({});
    } catch (err) {
      setError(githubishError(err));
    }
  }

  return (
    <div className="border-t border-line px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <Users className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Review generated drafts
          </h3>
          <p className="mt-1 max-w-xl text-xs leading-5 text-muted text-pretty">
            Approve or reject each draft before the workflow continues.{" "}
            <span className="font-medium text-fg">Both decisions are recorded as reviewed by you</span>{" "}
            and audited against this workflow.
          </p>
        </div>
        {!testsQuery.isLoading && drafts.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="secondary" size="sm" onClick={() => decideAll("approve")}>
              <ThumbsUp className="h-3 w-3" aria-hidden="true" />
              Approve all
            </Button>
            <Button variant="ghost" size="sm" onClick={() => decideAll("reject")}>
              <ThumbsDown className="h-3 w-3" aria-hidden="true" />
              Reject all
            </Button>
          </div>
        ) : null}
      </div>

      <div className="mt-3" aria-live="polite">
        {submitted ? (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-success/30 bg-success-soft/50 px-3 py-2 text-xs text-success">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Approval submitted. Decisions are attributed to you and recorded for this workflow.
          </div>
        ) : null}
        {error ? <InlineError message={error} /> : null}
      </div>

      {testsQuery.isLoading ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : testsQuery.isError ? (
        <InlineError
          message={`Could not load draft tests: ${githubishError(testsQuery.error)}`}
        />
      ) : drafts.length === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-line px-3 py-4 text-xs text-muted">
          No draft tests are currently awaiting review. Approved tests can still be reviewed on
          the{" "}
          <Link to={`/projects/${projectId}/tests`} className="text-accent hover:underline">
            Tests page
          </Link>
          .
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
          {drafts.map((test: Test) => {
            const decision = decisions[test.id];
            return (
              <li
                key={test.id}
                className={cn(
                  "flex flex-wrap items-start justify-between gap-3 px-3 py-2.5",
                  decision === "approve" && "bg-success-soft/25",
                  decision === "reject" && "bg-danger-soft/25",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-2xs text-accent">{test.key}</span>
                    <RiskBadge risk={test.risk_level} />
                    <StatusBadge status={test.review_status} />
                  </div>
                  <p className="mt-0.5 truncate text-xs font-medium">{test.title}</p>
                  <p className="mt-0.5 truncate text-2xs text-muted">
                    {test.feature} · {test.category} · {test.requirement_keys.length} requirement
                    {test.requirement_keys.length === 1 ? "" : "s"}
                  </p>
                </div>
                <div
                  className="flex shrink-0 items-center gap-1"
                  role="group"
                  aria-label={`Review ${test.key}`}
                >
                  <Button
                    size="sm"
                    variant={decision === "approve" ? "primary" : "secondary"}
                    aria-pressed={decision === "approve"}
                    onClick={() => setDecision(test.id, "approve")}
                  >
                    <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant={decision === "reject" ? "danger" : "ghost"}
                    aria-pressed={decision === "reject"}
                    onClick={() => setDecision(test.id, "reject")}
                  >
                    <ThumbsDown className="h-3 w-3" aria-hidden="true" />
                    Reject
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {drafts.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-2xs text-muted tabular">
            {counts.approve} approved · {counts.reject} rejected ·{" "}
            {Math.max(0, drafts.length - counts.approve - counts.reject)} undecided
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={submit}
            loading={approve.isPending}
            disabled={counts.approve + counts.reject === 0}
          >
            Submit decisions
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function WorkflowConsole({
  projectId,
  workflowId,
  onDismiss,
  onWorkflowLoaded,
}: {
  projectId: number;
  workflowId: number;
  onDismiss?: () => void;
  onWorkflowLoaded?: (workflow: Workflow) => void;
}) {
  const workflowQuery = useWorkflow(workflowId);
  const action = useWorkflowAction();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const workflow = workflowQuery.data;

  useEffect(() => {
    if (workflow) onWorkflowLoaded?.(workflow);
  }, [workflow, onWorkflowLoaded]);

  const terminal =
    workflow &&
    ["completed", "failed", "cancelled"].includes(workflow.status.toLowerCase());

  async function runAction(kind: "pause" | "resume" | "cancel") {
    setActionError(null);
    try {
      await action.mutateAsync({ id: workflowId, action: kind });
      setCancelOpen(false);
    } catch (err) {
      setActionError(githubishError(err));
    }
  }

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <WorkflowIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Workflow #{workflowId}
            {workflow ? <StatusBadge status={workflow.status} /> : null}
          </span>
        }
        description={
          workflow
            ? `Created ${formatDate(workflow.created_at)} · ${workflow.auto_approve ? "auto-approve on" : "human approval required"}`
            : "Loading workflow status…"
        }
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {workflow && !terminal ? (
              <>
                {workflow.status === "paused" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void runAction("resume")}
                    loading={action.isPending}
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    Resume
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void runAction("pause")}
                    loading={action.isPending}
                    disabled={workflow.status === "awaiting_approval"}
                  >
                    <Pause className="h-3 w-3" aria-hidden="true" />
                    Pause
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="dangerGhost"
                  onClick={() => setCancelOpen(true)}
                >
                  <Ban className="h-3 w-3" aria-hidden="true" />
                  Cancel
                </Button>
              </>
            ) : null}
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Refresh workflow"
              onClick={() => void workflowQuery.refetch()}
            >
              <RotateCw
                className={cn("h-3.5 w-3.5", workflowQuery.isFetching && "animate-spin")}
                aria-hidden="true"
              />
            </Button>
            {onDismiss ? (
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Hide workflow panel"
                onClick={onDismiss}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        }
      />

      <div aria-live="polite" className="sr-only">
        {workflow
          ? `Workflow ${workflow.id} is ${humanize(workflow.status)}${workflow.current_node ? ` at node ${workflow.current_node}` : ""}.`
          : "Workflow status loading."}
      </div>

      <CardBody>
        {workflowQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-4 w-40" />
          </div>
        ) : workflowQuery.isError ? (
          <InlineError
            message={`Could not load workflow: ${githubishError(workflowQuery.error)}`}
          />
        ) : !workflow ? (
          <EmptyState
            compact
            icon={<WorkflowIcon className="h-4 w-4" />}
            title="No workflow returned"
            description="The API returned an empty workflow payload."
          />
        ) : (
          <div className="space-y-4">
            {actionError ? <InlineError message={actionError} /> : null}
            {workflow.paused_reason ? (
              <div className="rounded-lg border border-warning/30 bg-warning-soft/50 px-3 py-2 text-xs text-warning">
                <span className="font-medium">Paused:</span> {workflow.paused_reason}
              </div>
            ) : null}
            {workflow.status === "failed" ? (
              <div className="rounded-lg border border-danger/30 bg-danger-soft/50 px-3 py-2 text-xs text-danger">
                This workflow failed. Inspect node errors below; no results are fabricated.
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Meta label="Current node" value={workflow.current_node ?? "—"} mono />
              <Meta label="Tokens used" value={formatCount(workflow.tokens_used)} />
              <Meta label="Started" value={formatDate(workflow.started_at)} />
              <Meta label="Finished" value={formatDate(workflow.finished_at)} />
            </div>

            <div>
              <p className="mb-2 text-2xs font-medium uppercase tracking-wide text-muted">
                Node timeline
              </p>
              <NodeTimeline workflow={workflow} />
            </div>
          </div>
        )}
      </CardBody>

      {workflow?.status === "awaiting_approval" ? (
        <ApprovalPanel projectId={projectId} workflow={workflow} />
      ) : null}

      <Dialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel workflow"
        description="Cancelling stops this workflow. Existing results and evidence are retained."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelOpen(false)}>
              Keep running
            </Button>
            <Button
              variant="danger"
              onClick={() => void runAction("cancel")}
              loading={action.isPending}
            >
              Cancel workflow
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-muted">
          Workflow #{workflowId} will be marked cancelled and will not continue. This cannot be
          undone from the dashboard.
        </p>
      </Dialog>
    </Card>
  );
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-2xs uppercase tracking-wide text-muted">{label}</p>
      <p className={cn("mt-0.5 truncate text-xs font-medium tabular", mono && "font-mono")}>
        {value}
      </p>
    </div>
  );
}
