import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Code2,
  Copy,
  FlaskConical,
  PlayCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import type { Test } from "@/lib/types";
import {
  githubishError,
  useCreateWorkflow,
  useTestCode,
  useTests,
  useUpdateTest,
} from "@/lib/hooks";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { exportTests } from "@/lib/export";
import { formatCount, formatValue, humanize } from "@/lib/format";
import { storeActiveWorkflowId } from "@/lib/workflowStorage";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { RiskBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Tabs } from "@/components/ui/Tabs";
import { Skeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState, InlineError } from "@/components/ui/ErrorState";
import { Dialog } from "@/components/ui/Dialog";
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

const REVIEW_OPTIONS = [
  { value: "", label: "All review states" },
  { value: "draft", label: "Draft" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const RISK_OPTIONS = [
  { value: "", label: "All risk levels" },
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

type ExportFormat = "csv" | "json" | "md";

export function TestsPage() {
  const { id } = useParams();
  const projectId = Number(id);
  useDocumentTitle("Tests");

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");
  const [risk, setRisk] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [active, setActive] = useState<Test | null>(null);
  const [exportScope, setExportScope] = useState<"selected" | "filtered">("filtered");
  const [banner, setBanner] = useState<{ workflowId: number; status: string } | null>(null);
  const [executeError, setExecuteError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setSelected(new Set());
  }, [debouncedSearch, reviewStatus, risk]);

  const filters = useMemo(
    () => ({
      ...(debouncedSearch.trim() ? { q: debouncedSearch.trim() } : {}),
      ...(reviewStatus ? { review_status: reviewStatus } : {}),
      ...(risk ? { risk_level: risk } : {}),
    }),
    [debouncedSearch, reviewStatus, risk],
  );

  const testsQuery = useTests(projectId, filters);
  const updateTest = useUpdateTest(projectId);
  const createWorkflow = useCreateWorkflow();

  const tests = testsQuery.data ?? [];
  const allSelected = tests.length > 0 && tests.every((test) => selected.has(test.id));
  const selectedTests = tests.filter((test) => selected.has(test.id));
  const exportSet = exportScope === "selected" && selectedTests.length > 0 ? selectedTests : tests;

  function toggleAll() {
    setSelected((current) => {
      const next = new Set(current);
      if (allSelected) tests.forEach((test) => next.delete(test.id));
      else tests.forEach((test) => next.add(test.id));
      return next;
    });
  }

  function toggleOne(test: Test) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(test.id)) next.delete(test.id);
      else next.add(test.id);
      return next;
    });
  }

  function handleExport(format: ExportFormat) {
    if (exportSet.length === 0) return;
    exportTests(exportSet, format);
  }

  async function handleExecute() {
    setExecuteError(null);
    if (selected.size === 0) {
      setExecuteError("Select at least one test to execute.");
      return;
    }
    try {
      const workflow = await createWorkflow.mutateAsync({
        project_id: projectId,
        selection: { mode: "ids", ids: Array.from(selected).sort((a, b) => a - b) },
      });
      if (workflow && typeof workflow === "object" && "id" in workflow) {
        storeActiveWorkflowId(projectId, workflow.id);
        setBanner({ workflowId: workflow.id, status: String(workflow.status) });
        setSelected(new Set());
      }
    } catch (err) {
      setExecuteError(githubishError(err));
    }
  }

  async function handleReview(test: Test, status: "approved" | "rejected") {
    const updated = await updateTest.mutateAsync({ id: test.id, review_status: status });
    if (updated && typeof updated === "object" && "id" in updated) {
      setActive(updated);
    } else {
      setActive({ ...test, review_status: status });
    }
    return status;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tests"
        description="Generated test cases with human review. Approve or reject drafts, inspect generated code, and execute a specific selection."
        meta={
          <>
            <Badge variant="outline">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              {formatCount(tests.length)} shown
            </Badge>
            {selected.size > 0 ? (
              <Badge variant="accent">{formatCount(selected.size)} selected</Badge>
            ) : null}
          </>
        }
      />

      {banner ? (
        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-xs text-accent"
        >
          <span className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Workflow #{banner.workflowId} created ({humanize(banner.status)}). Track approvals and
            execution on the project page.
          </span>
          <Link
            to={`/projects/${projectId}`}
            className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
          >
            Open workflow
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-end gap-2 border-b border-line p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <Input
              aria-label="Search tests"
              placeholder="Search key, title, or feature"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Select
            aria-label="Filter by review status"
            value={reviewStatus}
            onChange={(event) => setReviewStatus(event.target.value)}
            options={REVIEW_OPTIONS}
            className="h-8 w-44 text-xs"
          />
          <Select
            aria-label="Filter by risk"
            value={risk}
            onChange={(event) => setRisk(event.target.value)}
            options={RISK_OPTIONS}
            className="h-8 w-36 text-xs"
          />
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <Select
              aria-label="Export scope"
              value={exportScope}
              onChange={(event) =>
                setExportScope(event.target.value as "selected" | "filtered")
              }
              options={[
                { value: "filtered", label: "Export filtered" },
                { value: "selected", label: "Export selected" },
              ]}
              className="h-8 w-36 text-xs"
            />
            <div className="flex overflow-hidden rounded-md border border-line">
              <button
                type="button"
                onClick={() => handleExport("csv")}
                disabled={exportSet.length === 0}
                className="flex h-8 items-center gap-1 bg-surface px-2 text-2xs text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-50"
                title="Export CSV"
              >
                CSV
              </button>
              <button
                type="button"
                onClick={() => handleExport("json")}
                disabled={exportSet.length === 0}
                className="flex h-8 items-center gap-1 border-l border-line bg-surface px-2 text-2xs text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-50"
                title="Export JSON"
              >
                JSON
              </button>
              <button
                type="button"
                onClick={() => handleExport("md")}
                disabled={exportSet.length === 0}
                className="flex h-8 items-center gap-1 border-l border-line bg-surface px-2 text-2xs text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-50"
                title="Export Markdown"
              >
                MD
              </button>
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={handleExecute}
              disabled={selected.size === 0}
              loading={createWorkflow.isPending}
            >
              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Execute selected
            </Button>
          </div>
        </div>

        {executeError ? (
          <div className="border-b border-line p-3">
            <InlineError message={executeError} />
          </div>
        ) : null}
        {updateTest.isError ? (
          <div className="border-b border-line p-3">
            <InlineError message={githubishError(updateTest.error)} />
          </div>
        ) : null}

        {testsQuery.isLoading ? (
          <TableSkeleton rows={8} cols={7} />
        ) : testsQuery.isError ? (
          <div className="p-4">
            <ErrorState
              title="Could not load tests"
              message={githubishError(testsQuery.error)}
              onRetry={() => void testsQuery.refetch()}
            />
          </div>
        ) : tests.length === 0 ? (
          <div className="p-4">
            {debouncedSearch || reviewStatus || risk ? (
              <EmptyState
                compact
                icon={<Search className="h-4 w-4" />}
                title="No tests match these filters"
                description="Adjust the search or clear the review/risk filters."
                action={
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSearch("");
                      setDebouncedSearch("");
                      setReviewStatus("");
                      setRisk("");
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<FlaskConical className="h-4 w-4" />}
                title="No tests generated yet"
                description="Run a workflow from the project page to explore requirements and generate draft test cases. Approved tests can then be executed with evidence capture."
                action={
                  <Link
                    to={`/projects/${projectId}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-xs font-medium text-accent-fg hover:opacity-90"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Open project to run a workflow
                  </Link>
                }
              />
            )}
          </div>
        ) : (
          <TableWrap>
            <THead>
              <TR>
                <TH className="w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all visible tests"
                    checked={allSelected}
                    onChange={toggleAll}
                    className="h-3.5 w-3.5 accent-[rgb(var(--accent))]"
                  />
                </TH>
                <TH>Key</TH>
                <TH>Test</TH>
                <TH>Feature</TH>
                <TH>Priority</TH>
                <TH>Risk</TH>
                <TH>Review</TH>
                <TH>Last status</TH>
                <TH className="text-right">Open</TH>
              </TR>
            </THead>
            <TBody>
              {tests.map((test) => (
                <TR
                  key={test.id}
                  tabIndex={0}
                  className={cn(
                    "cursor-pointer hover:bg-surface-2/50 focus-visible:bg-surface-2/70",
                    selected.has(test.id) && "bg-accent-soft/30",
                  )}
                  onClick={() => setActive(test)}
                  onKeyDown={(event) => {
                    if (
                      event.target === event.currentTarget &&
                      (event.key === "Enter" || event.key === " ")
                    ) {
                      event.preventDefault();
                      setActive(test);
                    }
                  }}
                >
                  <TD onClick={(event) => event.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${test.key}`}
                      checked={selected.has(test.id)}
                      onChange={() => toggleOne(test)}
                      className="h-3.5 w-3.5 accent-[rgb(var(--accent))]"
                    />
                  </TD>
                  <TD>
                    <span className="font-mono text-2xs font-medium text-accent">{test.key}</span>
                  </TD>
                  <TD className="max-w-[360px]">
                    <span className="line-clamp-2 text-xs font-medium">{test.title}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1">
                      {test.automation_feasible ? (
                        <Badge variant="success" className="gap-1">
                          <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                          Automatable
                        </Badge>
                      ) : (
                        <Badge variant="outline">Manual</Badge>
                      )}
                      {(test.requirement_keys ?? []).slice(0, 2).map((key) => (
                        <span
                          key={key}
                          className="rounded border border-line bg-surface-2 px-1 py-px font-mono text-2xs text-muted"
                        >
                          {key}
                        </span>
                      ))}
                      {(test.requirement_keys?.length ?? 0) > 2 ? (
                        <span className="text-2xs text-muted">
                          +{test.requirement_keys.length - 2}
                        </span>
                      ) : null}
                    </span>
                  </TD>
                  <TD className="whitespace-nowrap text-xs text-muted">{test.feature || "—"}</TD>
                  <TD>
                    <Badge variant="outline">{test.priority || "—"}</Badge>
                  </TD>
                  <TD>
                    <RiskBadge risk={test.risk_level} />
                  </TD>
                  <TD>
                    <StatusBadge status={test.review_status} />
                  </TD>
                  <TD>
                    {test.last_status ? (
                      <StatusBadge status={test.last_status} dot={false} />
                    ) : (
                      <Dash reason="This test has not been executed yet." />
                    )}
                  </TD>
                  <TD className="text-right">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Review ${test.key}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setActive(test);
                      }}
                    >
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableWrap>
        )}
      </Card>

      <p className="text-2xs text-muted">
        Exports are generated in your browser. Export scope:{" "}
        <span className="font-medium text-fg">
          {exportScope === "selected" && selectedTests.length === 0
            ? "filtered results (no selection)"
            : exportScope === "selected"
              ? `${formatCount(exportSet.length)} selected tests`
              : `${formatCount(exportSet.length)} filtered tests`}
        </span>
        .
      </p>

      <TestDrawer
        test={active}
        projectId={projectId}
        onClose={() => setActive(null)}
        onReview={handleReview}
        reviewing={updateTest.isPending}
      />
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

function TestDrawer({
  test,
  projectId,
  onClose,
  onReview,
  reviewing,
}: {
  test: Test | null;
  projectId: number;
  onClose: () => void;
  onReview: (test: Test, status: "approved" | "rejected") => Promise<"approved" | "rejected">;
  reviewing: boolean;
}) {
  const [tab, setTab] = useState<"steps" | "code" | "details">("steps");
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const codeQuery = useTestCode(test?.id ?? null);

  useEffect(() => {
    if (test) {
      setTab("steps");
      setReviewMessage(null);
      setReviewError(null);
    }
  }, [test?.id]);

  if (!test) return null;

  async function review(status: "approved" | "rejected") {
    setReviewError(null);
    try {
      await onReview(test as Test, status);
      setReviewMessage(
        status === "approved"
          ? "Approved by you. This decision is recorded in the test review history."
          : "Rejected by you. This test will not be executed until revised and approved.",
      );
    } catch (err) {
      setReviewError(githubishError(err));
    }
  }

  return (
    <Dialog
      open={test !== null}
      onClose={onClose}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-accent">{test.key}</span>
          {test.title}
        </span>
      }
      description={`${test.feature || "No feature"} · ${test.category || "No category"} · ${test.technique || "No technique"}`}
      side="right"
      widthClass="max-w-2xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="dangerGhost"
            onClick={() => void review("rejected")}
            loading={reviewing}
            disabled={test.review_status === "rejected"}
          >
            <ThumbsDown className="h-3 w-3" aria-hidden="true" />
            Reject
          </Button>
          <Button
            variant="primary"
            onClick={() => void review("approved")}
            loading={reviewing}
            disabled={test.review_status === "approved"}
          >
            <ThumbsUp className="h-3 w-3" aria-hidden="true" />
            Approve
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={test.review_status} />
          <RiskBadge risk={test.risk_level} />
          <Badge variant="outline">{test.priority || "No priority"}</Badge>
          {test.automation_feasible ? (
            <Badge variant="success">Automation feasible</Badge>
          ) : (
            <Badge variant="outline">Not automatable</Badge>
          )}
          {test.last_status ? (
            <Badge variant="info">Last: {humanize(test.last_status)}</Badge>
          ) : null}
        </div>

        <div aria-live="polite" className="space-y-2">
          {reviewMessage ? (
            <div className="flex items-start gap-2 rounded-lg border border-success/30 bg-success-soft/50 px-3 py-2 text-xs text-success">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {reviewMessage}
            </div>
          ) : null}
          {reviewError ? <InlineError message={reviewError} /> : null}
        </div>

        <p className="text-xs leading-5 text-muted">{test.description || "No description provided."}</p>

        <Tabs
          value={tab}
          onChange={(value) => setTab(value as "steps" | "code" | "details")}
          items={[
            { value: "steps", label: "Steps", count: test.steps?.length ?? 0 },
            { value: "code", label: "Generated code" },
            { value: "details", label: "Details" },
          ]}
          label="Test sections"
        />

        {tab === "steps" ? (
          <div className="space-y-3">
            {test.steps?.length ? (
              <div className="overflow-hidden rounded-lg border border-line">
                <TableWrap>
                  <THead>
                    <TR>
                      <TH className="w-8">#</TH>
                      <TH>Action</TH>
                      <TH>Target</TH>
                      <TH>Value</TH>
                      <TH>Expected</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {test.steps.map((step, index) => (
                      <TR key={index}>
                        <TD className="tabular text-2xs text-muted">{index + 1}</TD>
                        <TD className="text-xs font-medium">{step.action || "—"}</TD>
                        <TD className="font-mono text-2xs text-muted">
                          {step.target || <Dash reason="No target specified." />}
                        </TD>
                        <TD className="font-mono text-2xs text-muted">
                          {step.value ?? "—"}
                        </TD>
                        <TD className="text-xs text-muted">
                          {step.expected || <Dash reason="No expectation specified." />}
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </TableWrap>
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-line px-3 py-4 text-xs text-muted">
                No manual steps were returned for this test.
              </p>
            )}
            <div className="rounded-lg border border-line bg-surface-2/60 px-3 py-2">
              <p className="text-2xs font-medium uppercase tracking-wide text-muted">
                Expected final state
              </p>
              <p className="mt-1 text-xs leading-5">
                {test.expected_final || <Dash reason="No expected final state provided." />}
              </p>
            </div>
          </div>
        ) : null}

        {tab === "code" ? (
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-2xs text-muted">
                <Terminal className="h-3 w-3" aria-hidden="true" />
                GET /tests/{test.id}/code
              </p>
              {codeQuery.data ? <CopyButton text={codeQuery.data} /> : null}
            </div>
            {codeQuery.isLoading ? (
              <div className="space-y-2 rounded-lg border border-line bg-surface-2 p-3">
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ) : codeQuery.isError ? (
              <div className="rounded-lg border border-dashed border-line px-3 py-5 text-center text-xs text-muted">
                <Code2 className="mx-auto mb-1.5 h-4 w-4 text-faint" aria-hidden="true" />
                No generated code available for this test.
                <span className="mt-1 block text-2xs">
                  {githubishError(codeQuery.error)}
                </span>
              </div>
            ) : (
              <pre className="max-h-[420px] overflow-auto rounded-lg border border-line bg-surface-2 p-3 font-mono text-2xs leading-5 text-fg">
                <code>{codeQuery.data || "# The API returned empty code for this test."}</code>
              </pre>
            )}
            {test.automation?.length ? (
              <div className="mt-4">
                <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wide text-muted">
                  Automation steps (structured)
                </h3>
                <ol className="divide-y divide-line rounded-lg border border-line">
                  {test.automation.map((step, index) => (
                    <li key={index} className="flex gap-2 px-3 py-2 text-xs">
                      <span className="tabular text-2xs text-muted">{index + 1}.</span>
                      <span>
                        <span className="font-medium">{step.action}</span>
                        {step.target ? (
                          <span className="ml-1 font-mono text-2xs text-accent">{step.target}</span>
                        ) : null}
                        {step.value ? (
                          <span className="ml-1 font-mono text-2xs text-muted">= {step.value}</span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === "details" ? (
          <div className="space-y-4">
            <DetailSection title="Preconditions">
              {test.preconditions?.length ? (
                <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-muted">
                  {test.preconditions.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">No explicit preconditions.</p>
              )}
            </DetailSection>

            <DetailSection title="Assumptions">
              {test.assumptions?.length ? (
                <ul className="space-y-1.5">
                  {test.assumptions.map((item) => (
                    <li
                      key={item}
                      className="rounded-md border border-line bg-surface-2/50 px-2.5 py-1.5 text-xs leading-5 text-muted"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">No assumptions recorded.</p>
              )}
            </DetailSection>

            <DetailSection title="Test data">
              {test.test_data && Object.keys(test.test_data).length > 0 ? (
                <dl className="divide-y divide-line rounded-lg border border-line">
                  {Object.entries(test.test_data).map(([key, value]) => (
                    <div key={key} className="flex gap-3 px-3 py-2 text-xs">
                      <dt className="w-36 shrink-0 font-mono text-2xs text-muted">{key}</dt>
                      <dd className="min-w-0 break-all">{formatValue(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-xs text-muted">No test data provided.</p>
              )}
            </DetailSection>

            <DetailSection title="Requirements">
              {test.requirement_keys?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {test.requirement_keys.map((key) => (
                    <Link
                      key={key}
                      to={`/projects/${projectId}/requirements`}
                      className="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-2xs text-muted hover:border-line-strong hover:text-fg"
                    >
                      {key}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted">No requirement links reported.</p>
              )}
            </DetailSection>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
        {title}
      </h3>
      {children}
    </section>
  );
}
