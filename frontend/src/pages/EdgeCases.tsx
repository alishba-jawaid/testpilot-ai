import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowUpDown,
  Bot,
  CheckCircle2,
  FlaskConical,
  Search,
  ShieldQuestion,
  Sparkles,
  TriangleAlert,
  Wand2,
} from "lucide-react";
import type { EdgeCase } from "@/lib/types";
import { githubishError, useEdgeCases } from "@/lib/hooks";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { formatCount, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { RiskBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Dialog } from "@/components/ui/Dialog";
import { Dash } from "@/components/ui/Tooltip";
import { cn } from "@/lib/utils";

type SortOrder = "score-desc" | "score-asc" | "key";

function isConfirmed(edgeCase: EdgeCase): boolean {
  const status = edgeCase.status.toLowerCase();
  return status.includes("confirm") || status === "accepted" || status === "validated";
}

export function EdgeCasesPage() {
  const { id } = useParams();
  const projectId = Number(id);
  useDocumentTitle("Edge case lab");
  const query = useEdgeCases(projectId);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortOrder>("score-desc");
  const [active, setActive] = useState<EdgeCase | null>(null);

  const all = query.data ?? [];
  const maxScore = useMemo(
    () => all.reduce((max, item) => Math.max(max, item.risk_score || 0), 0),
    [all],
  );

  const edgeCases = useMemo(() => {
    const queryText = search.trim().toLowerCase();
    const filtered = all.filter((edgeCase) => {
      if (!queryText) return true;
      return (
        edgeCase.key.toLowerCase().includes(queryText) ||
        edgeCase.title.toLowerCase().includes(queryText) ||
        edgeCase.category.toLowerCase().includes(queryText) ||
        edgeCase.rationale.toLowerCase().includes(queryText)
      );
    });
    return [...filtered].sort((a, b) => {
      if (sort === "key") return a.key.localeCompare(b.key);
      if (sort === "score-asc") return a.risk_score - b.risk_score;
      return b.risk_score - a.risk_score;
    });
  }, [all, search, sort]);

  if (query.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Edge case lab" description="Loading edge cases…" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-20" />
          ))}
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-52" />
          ))}
        </div>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-5">
        <PageHeader title="Edge case lab" description="Risky paths beyond the happy path." />
        <ErrorState
          title="Could not load edge cases"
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
          title="Edge case lab"
          description="Generated edge cases ranked by risk, with the rationale and proposed coverage."
        />
        <EmptyState
          icon={<TriangleAlert className="h-4 w-4" />}
          title="No edge cases generated"
          description="Run a workflow to explore failure modes, boundary conditions, and risky state transitions. Nothing here is invented by the dashboard."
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
      </div>
    );
  }

  const confirmedCount = all.filter(isConfirmed).length;
  const highRisk = all.filter((item) =>
    ["high", "critical"].includes(item.risk.toLowerCase()),
  ).length;
  const automatable = all.filter((item) => item.automation_feasible).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Edge case lab"
        description="Generated hypotheses ranked by risk. Confirmed cases have been reviewed by a human; generated cases are proposals."
        meta={
          <span className="inline-flex items-center gap-2 text-2xs text-muted">
            <Wand2 className="h-3 w-3" aria-hidden="true" />
            All cases originate from generation. “Confirmed” reflects adjudication, not a test
            result.
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total edge cases" value={all.length} icon={<TriangleAlert className="h-3.5 w-3.5" />} />
        <Stat
          label="High / critical risk"
          value={highRisk}
          icon={<AlertTriangle className="h-3.5 w-3.5" />}
          tone={highRisk > 0 ? "danger" : "default"}
        />
        <Stat
          label="Confirmed by review"
          value={confirmedCount}
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          tone={confirmedCount > 0 ? "success" : "default"}
        />
        <Stat
          label="Automatable"
          value={automatable}
          icon={<Bot className="h-3.5 w-3.5" />}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
            aria-hidden="true"
          />
          <Input
            aria-label="Search edge cases"
            placeholder="Search key, title, category, or rationale"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Select
          aria-label="Sort edge cases"
          value={sort}
          onChange={(event) => setSort(event.target.value as SortOrder)}
          options={[
            { value: "score-desc", label: "Highest risk first" },
            { value: "score-asc", label: "Lowest risk first" },
            { value: "key", label: "Key A–Z" },
          ]}
          className="h-8 w-44 text-xs"
        />
        <Badge variant="outline" className="gap-1">
          <ArrowUpDown className="h-2.5 w-2.5" aria-hidden="true" />
          {formatCount(edgeCases.length)} shown
        </Badge>
      </div>

      {edgeCases.length === 0 ? (
        <EmptyState
          compact
          icon={<Search className="h-4 w-4" />}
          title="No edge cases match"
          description="Try a broader search term."
          action={
            <Button size="sm" variant="secondary" onClick={() => setSearch("")}>
              Clear search
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {edgeCases.map((edgeCase) => {
            const confirmed = isConfirmed(edgeCase);
            const score = Number.isFinite(edgeCase.risk_score) ? edgeCase.risk_score : null;
            const width =
              score !== null && maxScore > 0 ? Math.max(4, Math.min(100, (score / maxScore) * 100)) : 0;
            return (
              <button
                key={edgeCase.id}
                type="button"
                onClick={() => setActive(edgeCase)}
                className="group flex flex-col rounded-xl border border-line bg-surface p-4 text-left shadow-panel transition-colors hover:border-line-strong focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-2xs font-medium text-accent">
                        {edgeCase.key}
                      </span>
                      <RiskBadge risk={edgeCase.risk} />
                      <Badge variant={confirmed ? "success" : "neutral"} className="gap-1">
                        {confirmed ? (
                          <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                        ) : (
                          <Wand2 className="h-2.5 w-2.5" aria-hidden="true" />
                        )}
                        {confirmed ? "Confirmed" : "Generated"}
                      </Badge>
                      <Badge variant="outline">{edgeCase.category || "uncategorised"}</Badge>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold leading-5 group-hover:text-accent">
                      {edgeCase.title}
                    </h3>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-lg font-semibold tabular leading-6">
                      {score === null ? <Dash /> : formatNumber(score, 1)}
                    </p>
                    <p className="text-[10px] uppercase tracking-wide text-muted">risk score</p>
                  </div>
                </div>

                <div
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={maxScore || 100}
                  aria-valuenow={score ?? 0}
                  aria-label={`Risk score for ${edgeCase.key}`}
                >
                  <div
                    className={cn(
                      "h-full rounded-full",
                      ["critical", "high"].includes(edgeCase.risk.toLowerCase())
                        ? "bg-danger"
                        : edgeCase.risk.toLowerCase() === "medium"
                          ? "bg-warning"
                          : "bg-faint",
                    )}
                    style={{ width: `${width}%` }}
                  />
                </div>
                <p className="mt-1 text-[10px] text-faint">
                  Bar is relative to the highest score in this list.
                </p>

                <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted">
                  {edgeCase.rationale || "No rationale provided."}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-2.5 text-2xs text-muted">
                  <span className="flex items-center gap-1">
                    <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                    Impact: {edgeCase.impact || "—"}
                  </span>
                  <span className="flex items-center gap-1">
                    <ShieldQuestion className="h-2.5 w-2.5" aria-hidden="true" />
                    Probability: {edgeCase.probability || "—"}
                  </span>
                  <span className="flex items-center gap-1">
                    <Bot className="h-2.5 w-2.5" aria-hidden="true" />
                    {edgeCase.automation_feasible ? "Automatable" : "Manual"}
                  </span>
                  <span className="ml-auto font-mono text-2xs">
                    {edgeCase.requirement_keys?.length
                      ? edgeCase.requirement_keys.join(", ")
                      : "No linked requirements"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <EdgeCaseDialog
        edgeCase={active}
        maxScore={maxScore}
        onClose={() => setActive(null)}
      />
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

function EdgeCaseDialog({
  edgeCase,
  maxScore,
  onClose,
}: {
  edgeCase: EdgeCase | null;
  maxScore: number;
  onClose: () => void;
}) {
  if (!edgeCase) return null;
  const confirmed = isConfirmed(edgeCase);
  const score = Number.isFinite(edgeCase.risk_score) ? edgeCase.risk_score : null;
  const width =
    score !== null && maxScore > 0 ? Math.max(4, Math.min(100, (score / maxScore) * 100)) : 0;

  return (
    <Dialog
      open={edgeCase !== null}
      onClose={onClose}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-accent">{edgeCase.key}</span>
          {edgeCase.title}
        </span>
      }
      description={`${edgeCase.category || "Uncategorised"} · ${edgeCase.status || "Status not reported"}`}
      side="right"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <RiskBadge risk={edgeCase.risk} />
          <Badge variant={confirmed ? "success" : "neutral"}>
            {confirmed ? "Confirmed by review" : "Generated hypothesis"}
          </Badge>
          <StatusBadge status={edgeCase.status} />
          <Badge variant="outline" className="gap-1">
            <FlaskConical className="h-2.5 w-2.5" aria-hidden="true" />
            {edgeCase.automation_feasible ? "Automatable" : "Manual"}
          </Badge>
        </div>

        <div className="rounded-lg border border-line bg-surface-2/50 p-3">
          <div className="flex items-baseline justify-between">
            <p className="text-2xs font-medium uppercase tracking-wide text-muted">Risk score</p>
            <p className="text-lg font-semibold tabular">
              {score === null ? <Dash /> : formatNumber(score, 1)}
            </p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-3">
            <div
              className={cn(
                "h-full rounded-full",
                ["critical", "high"].includes(edgeCase.risk.toLowerCase())
                  ? "bg-danger"
                  : edgeCase.risk.toLowerCase() === "medium"
                    ? "bg-warning"
                    : "bg-faint",
              )}
              style={{ width: `${width}%` }}
            />
          </div>
          <p className="mt-1.5 text-2xs text-muted">
            Relative bar: highest score in this project is {formatNumber(maxScore, 1)}.
          </p>
        </div>

        <Section title="Rationale">
          <p className="whitespace-pre-wrap text-sm leading-6 text-muted">
            {edgeCase.rationale || "No rationale provided."}
          </p>
        </Section>

        <div className="grid gap-3 sm:grid-cols-2">
          <Section title="Impact">
            <p className="text-xs leading-5">{edgeCase.impact || "—"}</p>
          </Section>
          <Section title="Probability">
            <p className="text-xs leading-5">{edgeCase.probability || "—"}</p>
          </Section>
        </div>

        <Section title="Proposed test">
          <div className="rounded-lg border border-line bg-surface-2/50 px-3 py-2.5 text-xs leading-5">
            {edgeCase.proposed_test || "No proposed test provided."}
          </div>
        </Section>

        <Section title="Related requirements">
          {edgeCase.requirement_keys?.length ? (
            <div className="flex flex-wrap gap-1.5">
              {edgeCase.requirement_keys.map((key) => (
                <span
                  key={key}
                  className="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-2xs text-muted"
                >
                  {key}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted">No linked requirements.</p>
          )}
        </Section>

        <p className="rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-2xs leading-4 text-muted">
          “Generated” means the case came from model reasoning. “Confirmed” means a human validated
          it. Neither implies the edge case has been executed — check executions for evidence.
        </p>
      </div>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">
        {title}
      </h3>
      {children}
    </section>
  );
}
