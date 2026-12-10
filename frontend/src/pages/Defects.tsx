import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowRight,
  Bug,
  CheckCircle2,
  ChevronRight,
  CircleSlash,
  ClipboardCheck,
  CopyX,
  Download,
  FileText,
  FlaskConical,
  Layers,
  Search,
  ShieldAlert,
  Terminal,
  XCircle,
} from "lucide-react";
import type { Defect } from "@/lib/types";
import { githubishError, useDefects, useUpdateDefect } from "@/lib/hooks";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { exportDefects } from "@/lib/export";
import { formatCount } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SeverityBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState, InlineError } from "@/components/ui/ErrorState";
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

const SEVERITY_RANK: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };

const ADJUDICATION_OPTIONS = [
  { value: "", label: "All adjudications" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "rejected", label: "Rejected" },
  { value: "duplicate", label: "Duplicate" },
];

const SEVERITY_OPTIONS = [
  { value: "", label: "All severities" },
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

function duplicateCandidates(defect: Defect, all: Defect[]): Defect[] {
  const normalized = defect.summary.trim().toLowerCase();
  return all.filter((candidate) => {
    if (candidate.id === defect.id) return false;
    if (
      defect.test_case_id !== null &&
      candidate.test_case_id === defect.test_case_id
    ) {
      return true;
    }
    return normalized.length > 0 && candidate.summary.trim().toLowerCase() === normalized;
  });
}

export function DefectsPage() {
  const { id } = useParams();
  const projectId = Number(id);
  useDocumentTitle("Defects");
  const query = useDefects(projectId);
  const updateDefect = useUpdateDefect(projectId);
  const [search, setSearch] = useState("");
  const [adjudication, setAdjudication] = useState("");
  const [severity, setSeverity] = useState("");
  const [active, setActive] = useState<Defect | null>(null);
  const [lightbox, setLightbox] = useState<{ path: string; alt: string } | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionMessage, setDecisionMessage] = useState<string | null>(null);

  const all = query.data ?? [];

  const defects = useMemo(() => {
    const text = search.trim().toLowerCase();
    return all
      .filter((defect) => {
        if (adjudication && defect.adjudication !== adjudication) return false;
        if (severity && defect.severity !== severity) return false;
        if (!text) return true;
        return (
          defect.key.toLowerCase().includes(text) ||
          defect.summary.toLowerCase().includes(text) ||
          defect.feature.toLowerCase().includes(text) ||
          defect.root_cause.toLowerCase().includes(text)
        );
      })
      .sort((a, b) => {
        const rank = (SEVERITY_RANK[b.severity] ?? 0) - (SEVERITY_RANK[a.severity] ?? 0);
        return rank !== 0 ? rank : a.key.localeCompare(b.key);
      });
  }, [all, search, adjudication, severity]);

  async function adjudicate(defect: Defect, decision: "confirmed" | "rejected" | "duplicate") {
    setDecisionError(null);
    setDecisionMessage(null);
    try {
      const updated = await updateDefect.mutateAsync({
        id: defect.id,
        adjudication: decision,
      });
      setActive(
        updated && typeof updated === "object" && "id" in updated
          ? updated
          : { ...defect, adjudication: decision },
      );
      setDecisionMessage(
        `Adjudication recorded as ${decision} by you. This decision is attributed to your review.`,
      );
    } catch (err) {
      setDecisionError(githubishError(err));
    }
  }

  if (query.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Defects" description="Loading defect reports…" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-20" />
          ))}
        </div>
        <Card>
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-10" />
            ))}
          </div>
        </Card>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-5">
        <PageHeader title="Defects" description="Adjudicated failure reports with evidence." />
        <ErrorState
          title="Could not load defects"
          message={githubishError(query.error)}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }

  if (all.length === 0) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Defects"
          description="Failure reports with reproduction steps, evidence, root-cause hypotheses, and adjudication."
        />
        <EmptyState
          icon={<Bug className="h-4 w-4" />}
          title="No defects reported"
          description="Defects appear after execution when failures are triaged. Run a workflow and execute tests; reports will be listed here with their evidence."
          action={
            <Link
              to={`/projects/${projectId}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-xs font-medium text-accent-fg hover:opacity-90"
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              Open project
            </Link>
          }
        />
      </div>
    );
  }

  const confirmed = all.filter((defect) => defect.adjudication === "confirmed").length;
  const pending = all.filter((defect) => defect.adjudication === "pending").length;
  const critical = all.filter((defect) => defect.severity === "critical").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Defects"
        description="Human adjudication is explicit: confirm, reject, or mark duplicate. Reports never become “confirmed” without review."
        actions={
          <Button
            variant="secondary"
            onClick={() => exportDefects(defects)}
            disabled={defects.length === 0}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export Markdown
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Defects" value={all.length} icon={<Bug className="h-3.5 w-3.5" />} />
        <Stat
          label="Confirmed by you"
          value={confirmed}
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          tone="success"
        />
        <Stat label="Pending adjudication" value={pending} icon={<ClipboardCheck className="h-3.5 w-3.5" />} />
        <Stat
          label="Critical severity"
          value={critical}
          icon={<ShieldAlert className="h-3.5 w-3.5" />}
          tone={critical > 0 ? "danger" : "default"}
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-2 border-b border-line p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <Input
              aria-label="Search defects"
              placeholder="Search key, summary, feature, or root cause"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Select
            aria-label="Filter by severity"
            value={severity}
            onChange={(event) => setSeverity(event.target.value)}
            options={SEVERITY_OPTIONS}
            className="h-8 w-36 text-xs"
          />
          <Select
            aria-label="Filter by adjudication"
            value={adjudication}
            onChange={(event) => setAdjudication(event.target.value)}
            options={ADJUDICATION_OPTIONS}
            className="h-8 w-44 text-xs"
          />
          <Badge variant="outline" className="mb-1.5">
            {formatCount(defects.length)} shown
          </Badge>
        </div>

        {defects.length === 0 ? (
          <div className="p-4">
            <EmptyState
              compact
              icon={<Search className="h-4 w-4" />}
              title="No defects match these filters"
              description="Adjust the search or filters to see more reports."
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setSearch("");
                    setSeverity("");
                    setAdjudication("");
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
                <TH>Key</TH>
                <TH>Summary</TH>
                <TH>Feature</TH>
                <TH>Severity</TH>
                <TH>Priority</TH>
                <TH>Status</TH>
                <TH>Adjudication</TH>
                <TH className="text-right">Test</TH>
                <TH className="text-right" />
              </TR>
            </THead>
            <TBody>
              {defects.map((defect) => {
                const candidates = duplicateCandidates(defect, all);
                return (
                  <TR
                    key={defect.id}
                    tabIndex={0}
                    className="cursor-pointer hover:bg-surface-2/50 focus-visible:bg-surface-2/70"
                    onClick={() => {
                      setActive(defect);
                      setDecisionMessage(null);
                      setDecisionError(null);
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.target === event.currentTarget &&
                        (event.key === "Enter" || event.key === " ")
                      ) {
                        event.preventDefault();
                        setActive(defect);
                        setDecisionMessage(null);
                        setDecisionError(null);
                      }
                    }}
                  >
                    <TD>
                      <span className="font-mono text-2xs font-medium text-accent">
                        {defect.key}
                      </span>
                    </TD>
                    <TD className="max-w-[360px]">
                      <span className="line-clamp-2 text-xs font-medium">{defect.summary}</span>
                      {candidates.length > 0 ? (
                        <Badge variant="warning" className="mt-1 gap-1">
                          <CopyX className="h-2.5 w-2.5" aria-hidden="true" />
                          Possible duplicate
                        </Badge>
                      ) : null}
                    </TD>
                    <TD className="whitespace-nowrap text-xs text-muted">{defect.feature || "—"}</TD>
                    <TD>
                      <SeverityBadge severity={defect.severity} />
                    </TD>
                    <TD>
                      <Badge variant="outline">{defect.priority || "—"}</Badge>
                    </TD>
                    <TD>
                      <StatusBadge status={defect.status} />
                    </TD>
                    <TD>
                      <StatusBadge status={defect.adjudication} />
                    </TD>
                    <TD className="text-right font-mono text-2xs text-muted">
                      {defect.test_case_id ?? "—"}
                    </TD>
                    <TD className="text-right">
                      <ChevronRight className="inline h-3.5 w-3.5 text-faint" aria-hidden="true" />
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </TableWrap>
        )}
      </Card>

      <DefectDialog
        defect={active}
        projectId={projectId}
        allDefects={all}
        onClose={() => setActive(null)}
        onAdjudicate={adjudicate}
        adjudicating={updateDefect.isPending}
        message={decisionMessage}
        error={decisionError}
        onExport={(defect) => exportDefects([defect])}
        onOpenScreenshot={(path, alt) => setLightbox({ path, alt })}
      />

      <Dialog
        open={lightbox !== null}
        onClose={() => setLightbox(null)}
        title="Defect evidence"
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

function Stat({
  label,
  value,
  icon,
  tone = "default",
}: {
  label: string;
  value: number | null | undefined;
  icon: ReactNode;
  tone?: "default" | "danger" | "success";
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
          tone === "danger" ? "text-danger" : tone === "success" ? "text-success" : "text-fg",
        )}
      >
        {value === null || value === undefined ? <Dash /> : formatCount(value)}
      </p>
    </div>
  );
}

function DefectDialog({
  defect,
  projectId,
  allDefects,
  onClose,
  onAdjudicate,
  adjudicating,
  message,
  error,
  onExport,
  onOpenScreenshot,
}: {
  defect: Defect | null;
  projectId: number;
  allDefects: Defect[];
  onClose: () => void;
  onAdjudicate: (defect: Defect, decision: "confirmed" | "rejected" | "duplicate") => Promise<void>;
  adjudicating: boolean;
  message: string | null;
  error: string | null;
  onExport: (defect: Defect) => void;
  onOpenScreenshot: (path: string, alt: string) => void;
}) {
  if (!defect) return null;
  const candidates = duplicateCandidates(defect, allDefects);
  const screenshots = defect.evidence?.screenshots ?? [];
  const logs = defect.evidence?.logs ?? [];

  return (
    <Dialog
      open={defect !== null}
      onClose={onClose}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-accent">{defect.key}</span>
          {defect.summary}
        </span>
      }
      description={`${defect.feature || "No feature"} · ${defect.priority || "No priority"} · adjudication: ${defect.adjudication}`}
      side="right"
      widthClass="max-w-2xl"
      footer={
        <>
          <Button variant="ghost" onClick={() => onExport(defect)}>
            <Download className="h-3 w-3" aria-hidden="true" />
            Export .md
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <SeverityBadge severity={defect.severity} />
          <StatusBadge status={defect.status} />
          <StatusBadge status={defect.adjudication} />
          <Badge variant="outline">Priority {defect.priority || "—"}</Badge>
          {defect.requirement_keys?.length ? (
            <Badge variant="outline" className="gap-1">
              <Layers className="h-2.5 w-2.5" aria-hidden="true" />
              {defect.requirement_keys.join(", ")}
            </Badge>
          ) : null}
        </div>

        <div aria-live="polite" className="space-y-2">
          {message ? (
            <div className="flex items-start gap-2 rounded-lg border border-success/30 bg-success-soft/50 px-3 py-2 text-xs text-success">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {message}
            </div>
          ) : null}
          {error ? <InlineError message={error} /> : null}
        </div>

        <section>
          <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
            Description
          </h3>
          <p className="whitespace-pre-wrap text-sm leading-6 text-muted">
            {defect.description || "No description provided."}
          </p>
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <section>
            <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
              Expected
            </h3>
            <p className="rounded-lg border border-line bg-surface-2/50 px-3 py-2 text-xs leading-5">
              {defect.expected || <Dash reason="No expected behavior provided." />}
            </p>
          </section>
          <section>
            <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
              Actual
            </h3>
            <p className="rounded-lg border border-danger/25 bg-danger-soft/30 px-3 py-2 text-xs leading-5">
              {defect.actual || <Dash reason="No actual behavior provided." />}
            </p>
          </section>
        </div>

        <section>
          <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
            Steps to reproduce
          </h3>
          {defect.steps?.length ? (
            <ol className="space-y-1.5">
              {defect.steps.map((step, index) => (
                <li key={`${step}-${index}`} className="flex gap-2 text-xs leading-5 text-muted">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-surface-2 text-2xs tabular">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-muted">No reproduction steps provided.</p>
          )}
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <section>
            <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
              Root cause
            </h3>
            <p className="text-xs leading-5">{defect.root_cause || <Dash reason="No root cause proposed." />}</p>
          </section>
          <section>
            <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
              Confidence
            </h3>
            <p className="text-xs leading-5">{defect.confidence || <Dash reason="No confidence reported." />}</p>
          </section>
        </div>

        <section>
          <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
            Next action
          </h3>
          <p className="rounded-lg border border-accent/20 bg-accent-soft/30 px-3 py-2 text-xs leading-5">
            {defect.next_action || <Dash reason="No next action proposed." />}
          </p>
        </section>

        {defect.test_case_id !== null ? (
          <section>
            <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
              Origin
            </h3>
            <Link
              to={`/projects/${projectId}/tests`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-muted hover:border-line-strong hover:text-fg"
            >
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Test case #{defect.test_case_id}
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </section>
        ) : null}

        <section>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
            <FileText className="h-3 w-3" aria-hidden="true" />
            Evidence
          </h3>
          {screenshots.length ? (
            <div className="grid grid-cols-2 gap-2">
              {screenshots.map((path, index) => (
                <EvidenceImage
                  key={`${path}-${index}`}
                  path={path}
                  alt={`Defect evidence ${index + 1} for ${defect.key}`}
                  className="aspect-video"
                  onOpen={() =>
                    onOpenScreenshot(path, `Defect evidence ${index + 1} for ${defect.key}`)
                  }
                />
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-line px-3 py-3 text-xs text-muted">
              No screenshots attached.
            </p>
          )}
          {logs.length ? (
            <div className="mt-2 space-y-2">
              {logs.map((log, index) => (
                <details key={index} className="group rounded-lg border border-line">
                  <summary className="flex cursor-pointer list-none items-center gap-1.5 px-2.5 py-1.5 text-2xs text-muted hover:text-fg">
                    <Terminal className="h-3 w-3" aria-hidden="true" />
                    Log {index + 1}
                    <ChevronRight
                      className="h-3 w-3 transition-transform group-open:rotate-90"
                      aria-hidden="true"
                    />
                  </summary>
                  <pre className="max-h-48 overflow-auto border-t border-line bg-surface-2 p-2 font-mono text-2xs leading-5">
                    {log}
                  </pre>
                </details>
              ))}
            </div>
          ) : null}
        </section>

        {candidates.length > 0 ? (
          <div className="rounded-lg border border-warning/30 bg-warning-soft/40 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide text-warning">
              <CopyX className="h-3 w-3" aria-hidden="true" />
              Possible duplicate of {candidates.map((candidate) => candidate.key).join(", ")}
            </p>
            <p className="mt-1 text-xs text-muted">
              Another defect shares this test case or summary. Marking duplicate is your decision —
              the hint is not automatic proof.
            </p>
          </div>
        ) : defect.adjudication === "duplicate" ? (
          <p className="rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-xs text-muted">
            Marked as a duplicate by review.
          </p>
        ) : null}

        <section>
          <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
            Adjudicate
          </h3>
          <p className="mb-2 text-xs leading-5 text-muted">
            Your decision is recorded against this defect and attributed to your review. Confirming
            does not change severity or priority.
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant={defect.adjudication === "confirmed" ? "primary" : "secondary"}
              onClick={() => void onAdjudicate(defect, "confirmed")}
              loading={adjudicating}
              disabled={defect.adjudication === "confirmed"}
              aria-pressed={defect.adjudication === "confirmed"}
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Confirm defect
            </Button>
            <Button
              size="sm"
              variant={defect.adjudication === "rejected" ? "danger" : "dangerGhost"}
              onClick={() => void onAdjudicate(defect, "rejected")}
              loading={adjudicating}
              disabled={defect.adjudication === "rejected"}
              aria-pressed={defect.adjudication === "rejected"}
            >
              <XCircle className="h-3 w-3" aria-hidden="true" />
              Reject report
            </Button>
            <Button
              size="sm"
              variant={defect.adjudication === "duplicate" ? "secondary" : "ghost"}
              onClick={() => void onAdjudicate(defect, "duplicate")}
              loading={adjudicating}
              disabled={defect.adjudication === "duplicate"}
              aria-pressed={defect.adjudication === "duplicate"}
            >
              <CircleSlash className="h-3 w-3" aria-hidden="true" />
              Mark duplicate
            </Button>
          </div>
        </section>

        <p className="rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-2xs leading-4 text-muted">
          Root cause and confidence are hypotheses from the report. Evidence is shown exactly as
          captured; unavailable screenshots are marked, never substituted.
        </p>
      </div>
    </Dialog>
  );
}
