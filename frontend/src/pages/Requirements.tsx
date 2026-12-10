import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  CircleHelp,
  FileText,
  Filter,
  GitBranch,
  Layers,
  Link2,
  ListChecks,
  Search,
  ShieldQuestion,
  Sparkles,
} from "lucide-react";
import type { Requirement, Test } from "@/lib/types";
import { githubishError, useRequirements, useTests } from "@/lib/hooks";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { formatCount } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { RiskBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Skeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState, InlineError } from "@/components/ui/ErrorState";
import { Dialog } from "@/components/ui/Dialog";
import {
  TableWrap,
  THead,
  TBody,
  TR,
  TH,
  TD,
} from "@/components/ui/Table";

const RISK_OPTIONS = [
  { value: "", label: "All risk levels" },
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

export function RequirementsPage() {
  const { id } = useParams();
  const projectId = Number(id);
  useDocumentTitle("Requirements");
  const requirementsQuery = useRequirements(projectId);
  const testsQuery = useTests(projectId, {});
  const [tab, setTab] = useState("requirements");
  const [search, setSearch] = useState("");
  const [risk, setRisk] = useState("");
  const [active, setActive] = useState<Requirement | null>(null);

  const tests = testsQuery.data ?? [];

  const requirements = useMemo(() => {
    const list = requirementsQuery.data ?? [];
    const query = search.trim().toLowerCase();
    return list.filter((requirement) => {
      if (risk && requirement.risk.toLowerCase() !== risk) return false;
      if (!query) return true;
      return (
        requirement.key.toLowerCase().includes(query) ||
        requirement.title.toLowerCase().includes(query) ||
        requirement.story.toLowerCase().includes(query)
      );
    });
  }, [requirementsQuery.data, search, risk]);

  const linkedByRequirement = useMemo(() => {
    const map = new Map<string, Test[]>();
    for (const test of tests) {
      for (const key of test.requirement_keys ?? []) {
        const list = map.get(key) ?? [];
        list.push(test);
        map.set(key, list);
      }
    }
    return map;
  }, [tests]);

  if (requirementsQuery.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Requirements" description="Loading requirements…" />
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

  if (requirementsQuery.isError) {
    return (
      <div className="space-y-5">
        <PageHeader title="Requirements" description="Requirements verified against generated tests." />
        <ErrorState
          title="Could not load requirements"
          message={githubishError(requirementsQuery.error)}
          onRetry={() => void requirementsQuery.refetch()}
        />
      </div>
    );
  }

  const allRequirements = requirementsQuery.data ?? [];
  const flagged = allRequirements.filter((item) => item.ambiguity_flags?.length > 0).length;
  const highRisk = allRequirements.filter((item) =>
    ["high", "critical"].includes(item.risk.toLowerCase()),
  ).length;
  const traced = allRequirements.filter(
    (item) =>
      item.linked_test_count > 0 || (linkedByRequirement.get(item.key)?.length ?? 0) > 0,
  ).length;

  if (allRequirements.length === 0) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Requirements"
          description="Captured requirements, linked tests, and ambiguity flags."
        />
        <EmptyState
          icon={<FileText className="h-4 w-4" />}
          title="No requirements captured"
          description="Run a project workflow to explore the app and extract requirements. This page will populate from the requirements endpoint — nothing is mocked."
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

  return (
    <div className="space-y-5">
      <PageHeader
        title="Requirements"
        description="Every requirement with its risk, ambiguity flags, and the tests that trace back to it."
        meta={
          <>
            <Badge variant="outline">{formatCount(allRequirements.length)} requirements</Badge>
            {flagged > 0 ? (
              <Badge variant="warning">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                {formatCount(flagged)} with ambiguity flags
              </Badge>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Summary label="Requirements" value={allRequirements.length} icon={<Layers className="h-3.5 w-3.5" />} />
        <Summary
          label="Traced to tests"
          value={traced}
          icon={<GitBranch className="h-3.5 w-3.5" />}
          hint="Requirements with at least one test referencing their key."
        />
        <Summary
          label="Ambiguity flags"
          value={flagged}
          icon={<ShieldQuestion className="h-3.5 w-3.5" />}
          tone={flagged > 0 ? "warning" : "default"}
        />
        <Summary
          label="High / critical risk"
          value={highRisk}
          icon={<AlertTriangle className="h-3.5 w-3.5" />}
          tone={highRisk > 0 ? "danger" : "default"}
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 pt-2">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: "requirements", label: "Requirement list", count: allRequirements.length },
              { value: "matrix", label: "Traceability matrix", count: allRequirements.length },
            ]}
            className="border-b-0"
          />
        </div>

        {tab === "requirements" ? (
          <>
            <div className="flex flex-wrap items-end gap-2 border-b border-line px-4 py-3">
              <div className="relative min-w-[220px] flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
                  aria-hidden="true"
                />
                <Input
                  aria-label="Search requirements"
                  placeholder="Search key, title, or story"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Select
                aria-label="Filter by risk"
                value={risk}
                onChange={(event) => setRisk(event.target.value)}
                options={RISK_OPTIONS}
                className="h-8 w-40 text-xs"
              />
              <Badge variant="outline" className="mb-1.5">
                <Filter className="h-2.5 w-2.5" aria-hidden="true" />
                {formatCount(requirements.length)} shown
              </Badge>
            </div>
            {requirements.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  compact
                  icon={<Search className="h-4 w-4" />}
                  title="No requirements match these filters"
                  description="Try a different search term or risk level."
                  action={
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setSearch("");
                        setRisk("");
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
                    <TH>Requirement</TH>
                    <TH>Type</TH>
                    <TH>Risk</TH>
                    <TH>Status</TH>
                    <TH>Ambiguity</TH>
                    <TH className="text-right">Linked tests</TH>
                    <TH className="text-right" />
                  </TR>
                </THead>
                <TBody>
                  {requirements.map((requirement) => {
                    const linked = linkedByRequirement.get(requirement.key) ?? [];
                    return (
                      <TR key={requirement.id} className="hover:bg-surface-2/50">
                        <TD>
                          <span className="font-mono text-2xs font-medium text-accent">
                            {requirement.key}
                          </span>
                        </TD>
                        <TD className="max-w-[380px]">
                          <button
                            type="button"
                            className="truncate text-left text-xs font-medium hover:text-accent"
                            onClick={() => setActive(requirement)}
                          >
                            {requirement.title || "Untitled requirement"}
                          </button>
                          <p className="line-clamp-2 mt-0.5 text-2xs leading-4 text-muted">
                            {requirement.story || "No story provided."}
                          </p>
                        </TD>
                        <TD>
                          <Badge variant="outline" className="whitespace-nowrap">
                            {requirement.type || "—"}
                          </Badge>
                        </TD>
                        <TD>
                          <RiskBadge risk={requirement.risk} />
                        </TD>
                        <TD>
                          <StatusBadge status={requirement.status} />
                        </TD>
                        <TD>
                          {requirement.ambiguity_flags?.length ? (
                            <div className="flex max-w-[220px] flex-wrap gap-1">
                              {requirement.ambiguity_flags.slice(0, 2).map((flag) => (
                                <Badge key={flag} variant="warning" className="gap-1">
                                  <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                                  {flag}
                                </Badge>
                              ))}
                              {requirement.ambiguity_flags.length > 2 ? (
                                <Badge variant="warning">
                                  +{requirement.ambiguity_flags.length - 2}
                                </Badge>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-2xs text-faint">None</span>
                          )}
                        </TD>
                        <TD className="text-right tabular text-xs">
                          {formatCount(
                            Number.isFinite(requirement.linked_test_count)
                              ? requirement.linked_test_count
                              : linked.length,
                          )}
                        </TD>
                        <TD className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setActive(requirement)}
                          >
                            View
                          </Button>
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
              </TableWrap>
            )}
          </>
        ) : (
          <div>
            {testsQuery.isError ? (
              <div className="p-4">
                <InlineError
                  message={`Linked test keys could not be verified: ${githubishError(testsQuery.error)}`}
                />
              </div>
            ) : null}
            <TableWrap>
              <THead>
                <TR>
                  <TH>Requirement</TH>
                  <TH>Risk</TH>
                  <TH className="text-right">Tests</TH>
                  <TH>Linked test keys</TH>
                  <TH>Ambiguity</TH>
                </TR>
              </THead>
              <TBody>
                {allRequirements.map((requirement) => {
                  const linked = linkedByRequirement.get(requirement.key) ?? [];
                  return (
                    <TR key={requirement.id} className="hover:bg-surface-2/50">
                      <TD className="max-w-[320px]">
                        <button
                          type="button"
                          onClick={() => setActive(requirement)}
                          className="flex items-start gap-2 text-left"
                        >
                          <span className="mt-0.5 font-mono text-2xs text-accent">
                            {requirement.key}
                          </span>
                          <span className="text-xs font-medium hover:text-accent">
                            {requirement.title}
                          </span>
                        </button>
                      </TD>
                      <TD>
                        <RiskBadge risk={requirement.risk} />
                      </TD>
                      <TD className="text-right tabular text-xs">
                        {testsQuery.isLoading ? (
                          <Skeleton className="ml-auto h-3 w-6" />
                        ) : (
                          formatCount(
                            Number.isFinite(requirement.linked_test_count)
                              ? requirement.linked_test_count
                              : linked.length,
                          )
                        )}
                      </TD>
                      <TD>
                        {testsQuery.isLoading ? (
                          <Skeleton className="h-3 w-28" />
                        ) : linked.length > 0 ? (
                          <div className="flex max-w-[420px] flex-wrap gap-1">
                            {linked.map((test) => (
                              <Link
                                key={test.id}
                                to={`/projects/${projectId}/tests`}
                                className="rounded border border-line bg-surface-2 px-1 py-0.5 font-mono text-2xs text-muted hover:border-line-strong hover:text-fg"
                              >
                                {test.key}
                              </Link>
                            ))}
                          </div>
                        ) : requirement.linked_test_count > 0 ? (
                          <Badge variant="outline" className="gap-1">
                            <CircleHelp className="h-2.5 w-2.5" aria-hidden="true" />
                            {formatCount(requirement.linked_test_count)} linked by API · keys
                            unavailable
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1">
                            <CircleHelp className="h-2.5 w-2.5" aria-hidden="true" />
                            No linked tests found
                          </Badge>
                        )}
                      </TD>
                      <TD>
                        {requirement.ambiguity_flags?.length ? (
                          <Badge variant="warning">
                            {requirement.ambiguity_flags.length} flag
                            {requirement.ambiguity_flags.length === 1 ? "" : "s"}
                          </Badge>
                        ) : (
                          <span className="text-2xs text-faint">None</span>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </TableWrap>
          </div>
        )}
      </Card>

      <RequirementDialog requirement={active} onClose={() => setActive(null)} />
    </div>
  );
}

function Summary({
  label,
  value,
  icon,
  hint,
  tone = "default",
}: {
  label: string;
  value: number | null | undefined;
  icon: ReactNode;
  hint?: string;
  tone?: "default" | "warning" | "danger";
}) {
  const toneClass =
    tone === "warning" ? "text-warning" : tone === "danger" ? "text-danger" : "text-fg";
  return (
    <div className="rounded-xl border border-line bg-surface p-3.5 shadow-panel">
      <p className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wide text-muted">
        {icon}
        {label}
      </p>
      <p className={`mt-1 text-xl font-semibold tabular ${toneClass}`} title={hint}>
        {value === null || value === undefined ? "—" : formatCount(value)}
      </p>
    </div>
  );
}

function RequirementDialog({
  requirement,
  onClose,
}: {
  requirement: Requirement | null;
  onClose: () => void;
}) {
  if (!requirement) return null;
  return (
    <Dialog
      open={requirement !== null}
      onClose={onClose}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-accent">{requirement.key}</span>
          {requirement.title}
        </span>
      }
      description={`${requirement.type || "Uncategorised"} · ${requirement.status || "Status not reported"}`}
      side="right"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <RiskBadge risk={requirement.risk} />
          <StatusBadge status={requirement.status} />
          <Badge variant="outline">
            <Link2 className="h-2.5 w-2.5" aria-hidden="true" />
            {formatCount(requirement.linked_test_count)} linked tests
          </Badge>
        </div>

        <Section title="Story">
          <p className="whitespace-pre-wrap text-sm leading-6 text-muted">
            {requirement.story || "No story text provided."}
          </p>
        </Section>

        <Section title="Acceptance criteria">
          {requirement.acceptance_criteria?.length ? (
            <ol className="space-y-2">
              {requirement.acceptance_criteria.map((criterion, index) => (
                <li key={criterion + index} className="flex gap-2 text-sm leading-6 text-muted">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-surface-2 text-2xs font-medium tabular text-muted">
                    {index + 1}
                  </span>
                  <span>{criterion}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-muted">No acceptance criteria captured.</p>
          )}
        </Section>

        <Section title="Ambiguity flags">
          {requirement.ambiguity_flags?.length ? (
            <ul className="space-y-1.5">
              {requirement.ambiguity_flags.map((flag) => (
                <li
                  key={flag}
                  className="flex items-start gap-2 rounded-md border border-warning/25 bg-warning-soft/40 px-2.5 py-1.5 text-xs text-warning"
                >
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                  {flag}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted">No ambiguity flags reported.</p>
          )}
        </Section>

        <Section title="Assumptions">
          {requirement.assumptions?.length ? (
            <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-muted">
              {requirement.assumptions.map((assumption) => (
                <li key={assumption}>{assumption}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted">No assumptions recorded.</p>
          )}
        </Section>

        <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-2xs leading-4 text-muted">
          <ListChecks className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          Requirement text is taken verbatim from the API. Review ambiguity flags before treating
          acceptance criteria as complete.
        </div>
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
