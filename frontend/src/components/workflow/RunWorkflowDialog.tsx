import { useEffect, useMemo, useState } from "react";
import { Search, Workflow as WorkflowIcon } from "lucide-react";
import type { Test, Workflow, WorkflowSelection } from "@/lib/types";
import { githubishError, useCreateWorkflow, useTests } from "@/lib/hooks";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Checkbox, Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { RiskBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { ErrorState, InlineError } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import { formatCount } from "@/lib/format";

export function RunWorkflowDialog({
  projectId,
  open,
  onClose,
  onCreated,
}: {
  projectId: number;
  open: boolean;
  onClose: () => void;
  onCreated: (workflow: Workflow) => void;
}) {
  const [mode, setMode] = useState<"all_approved" | "ids">("all_approved");
  const [autoApprove, setAutoApprove] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  const testsQuery = useTests(projectId, {}, { enabled: open });
  const createWorkflow = useCreateWorkflow();

  useEffect(() => {
    if (!open) return;
    setMode("all_approved");
    setAutoApprove(false);
    setSelected(new Set());
    setSearch("");
    setError(null);
  }, [open]);

  const tests = testsQuery.data ?? [];
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return tests;
    return tests.filter(
      (test) =>
        test.key.toLowerCase().includes(query) ||
        test.title.toLowerCase().includes(query) ||
        test.feature.toLowerCase().includes(query),
    );
  }, [tests, search]);

  function toggle(test: Test) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(test.id)) next.delete(test.id);
      else next.add(test.id);
      return next;
    });
  }

  async function handleSubmit() {
    setError(null);
    if (mode === "ids" && selected.size === 0) {
      setError("Select at least one test, or switch to “All approved tests”.");
      return;
    }
    const selection: WorkflowSelection =
      mode === "ids"
        ? { mode: "ids", ids: Array.from(selected).sort((a, b) => a - b) }
        : { mode: "all_approved" };
    try {
      const workflow = (await createWorkflow.mutateAsync({
        project_id: projectId,
        auto_approve: autoApprove,
        selection,
      })) as Workflow;
      onCreated(workflow);
    } catch (err) {
      setError(githubishError(err));
    }
  }

  const approvedCount = tests.filter((test) => test.review_status === "approved").length;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Run workflow"
      description="Generate and execute tests with the project's configured provider. The workflow pauses for approval unless auto-approve is on."
      widthClass="max-w-2xl"
      icon={<WorkflowIcon className="h-4 w-4" />}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            loading={createWorkflow.isPending}
          >
            Start workflow
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <InlineError message={error} /> : null}

        <div>
          <p className="text-2xs font-medium uppercase tracking-wide text-muted">
            Selection
          </p>
          <div className="mt-2 space-y-2">
            <label
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors",
                mode === "all_approved"
                  ? "border-accent/50 bg-accent-soft/40"
                  : "border-line hover:border-line-strong",
              )}
            >
              <input
                type="radio"
                name="selection-mode"
                value="all_approved"
                checked={mode === "all_approved"}
                onChange={() => setMode("all_approved")}
                className="mt-0.5 h-3.5 w-3.5 accent-[rgb(var(--accent))]"
              />
              <span>
                <span className="block text-sm font-medium">All approved tests</span>
                <span className="mt-0.5 block text-xs text-muted">
                  {approvedCount > 0
                    ? `${formatCount(approvedCount)} approved test${approvedCount === 1 ? "" : "s"} will be selected by the backend.`
                    : "No approved tests yet — the backend decides what this selection means."}
                </span>
              </span>
            </label>

            <label
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors",
                mode === "ids"
                  ? "border-accent/50 bg-accent-soft/40"
                  : "border-line hover:border-line-strong",
              )}
            >
              <input
                type="radio"
                name="selection-mode"
                value="ids"
                checked={mode === "ids"}
                onChange={() => setMode("ids")}
                className="mt-0.5 h-3.5 w-3.5 accent-[rgb(var(--accent))]"
              />
              <span className="w-full">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  Specific tests
                  {mode === "ids" ? (
                    <Badge variant="accent" className="tabular">
                      {formatCount(selected.size)} selected
                    </Badge>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  Pick exact test IDs to include in this run.
                </span>
              </span>
            </label>
          </div>
        </div>

        {mode === "ids" ? (
          <div className="rounded-lg border border-line">
            <div className="flex items-center gap-2 border-b border-line px-3 py-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
                  aria-hidden="true"
                />
                <Input
                  aria-label="Filter tests"
                  placeholder="Filter by key, title, or feature"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="h-8 border-0 bg-surface-2/60 pl-8 text-xs focus:ring-1"
                />
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setSelected((current) => {
                    const allSelected =
                      filtered.length > 0 && filtered.every((test) => current.has(test.id));
                    const next = new Set(current);
                    if (allSelected) filtered.forEach((test) => next.delete(test.id));
                    else filtered.forEach((test) => next.add(test.id));
                    return next;
                  })
                }
              >
                {filtered.length > 0 && filtered.every((test) => selected.has(test.id))
                  ? "Clear"
                  : "Select all"}
              </Button>
            </div>
            <div className="max-h-56 overflow-y-auto">
              {testsQuery.isLoading ? (
                <div className="space-y-2 p-3">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : testsQuery.isError ? (
                <ErrorState
                  compact
                  className="m-3 border-0 bg-transparent"
                  title="Could not load tests"
                  message={githubishError(testsQuery.error)}
                  onRetry={() => void testsQuery.refetch()}
                />
              ) : filtered.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-muted">
                  {tests.length === 0
                    ? "No tests available yet. Run the workflow once to generate drafts."
                    : "No tests match this filter."}
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {filtered.map((test) => (
                    <li key={test.id}>
                      <label className="flex cursor-pointer items-start gap-2.5 px-3 py-2 hover:bg-surface-2/60">
                        <input
                          type="checkbox"
                          checked={selected.has(test.id)}
                          onChange={() => toggle(test)}
                          className="mt-0.5 h-3.5 w-3.5 accent-[rgb(var(--accent))]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-2xs text-accent">{test.key}</span>
                            <span className="truncate text-xs font-medium">{test.title}</span>
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={test.review_status} />
                            <RiskBadge risk={test.risk_level} />
                            <span className="text-2xs text-muted">{test.feature}</span>
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}

        <Checkbox
          label="Auto-approve generated tests"
          description="The workflow will run without pausing for review. Decisions are attributed to the auto-approve setting, not a human reviewer."
          checked={autoApprove}
          onChange={(event) => setAutoApprove(event.target.checked)}
        />
      </div>
    </Dialog>
  );
}
