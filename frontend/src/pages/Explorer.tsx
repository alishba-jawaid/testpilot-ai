import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import {
  ArrowRight,
  Compass,
  Eye,
  Image as ImageIcon,
  Layers,
  MousePointerClick,
  Network,
  Radar,
  Route,
  ScanEye,
  TriangleAlert,
} from "lucide-react";
import type { Screen } from "@/lib/types";
import { githubishError, useScreens } from "@/lib/hooks";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { formatCount } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/StatusBadge";
import { Skeleton, CardSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Dialog } from "@/components/ui/Dialog";
import { EvidenceImage } from "@/components/EvidenceImage";
import { Dash } from "@/components/ui/Tooltip";
import { Button } from "@/components/ui/Button";
import {
  TableWrap,
  THead,
  TBody,
  TR,
  TH,
  TD,
} from "@/components/ui/Table";

const GRAPH_LIMIT = 30;

export function ExplorerPage() {
  const { id } = useParams();
  const projectId = Number(id);
  const { data: screens, isLoading, isError, error, refetch } = useScreens(projectId);
  useDocumentTitle("Screen explorer");
  const [active, setActive] = useState<Screen | null>(null);

  const maxDepth = useMemo(
    () =>
      screens?.reduce(
        (max, screen) => (Number.isFinite(screen.depth) ? Math.max(max, screen.depth) : max),
        0,
      ) ?? null,
    [screens],
  );

  const transitionCount = useMemo(
    () => screens?.reduce((sum, screen) => sum + (screen.transitions?.length ?? 0), 0) ?? 0,
    [screens],
  );

  if (isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Explorer" description="Loading discovered screens…" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-20" />
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <CardSkeleton key={index} />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-5">
        <PageHeader title="Explorer" description="Screens discovered during crawl." />
        <ErrorState
          title="Could not load screen map"
          message={githubishError(error)}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  if (!screens?.length) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Explorer"
          description="Screens, elements, and transitions discovered during the last exploration."
        />
        <EmptyState
          icon={<Radar className="h-4 w-4" />}
          title="No screens discovered yet"
          description="Run an automation workflow for this project. Exploration screenshots, elements, and transitions will appear here when the crawler reports them."
          action={
            <Badge variant="warning" className="px-2 py-1 text-xs">
              <TriangleAlert className="mr-1 h-3 w-3" aria-hidden="true" />
              Exploration is a snapshot, never a coverage guarantee
            </Badge>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Explorer"
        description="A map of screens the crawler reached, with UI elements and transitions. This is a snapshot of discovered screens — not a claim of total app coverage."
        actions={
          <Badge variant="outline">
            <Compass className="h-3 w-3" aria-hidden="true" />
            {formatCount(screens.length)} screens discovered
          </Badge>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryStat
          label="Screens discovered"
          value={screens.length}
          icon={<Layers className="h-3.5 w-3.5" />}
        />
        <SummaryStat
          label="Maximum depth"
          value={maxDepth}
          icon={<Route className="h-3.5 w-3.5" />}
          hint="Deepest level reached from the entry screen in this crawl."
        />
        <SummaryStat
          label="Transitions captured"
          value={transitionCount}
          icon={<Network className="h-3.5 w-3.5" />}
        />
        <SummaryStat
          label="Screens with screenshots"
          value={screens.filter((screen) => !!screen.screenshot_path).length}
          icon={<ImageIcon className="h-3.5 w-3.5" />}
        />
      </div>

      <div className="rounded-lg border border-warning/30 bg-warning-soft/40 px-3 py-2 text-xs leading-5 text-warning">
        <span className="font-medium">Exploration scope:</span> the crawler discovers what it can
        reach within its configured budget. Missing screens may mean truncation, not absence.
        Never treat this view as total application coverage.
      </div>

      <Card>
        <CardHeader
          title="Navigation graph"
          description="Nodes are discovered screens. Arrows are recorded transitions; edge labels are available in screen details."
          actions={
            screens.length > GRAPH_LIMIT ? (
              <Badge variant="warning">
                Showing {GRAPH_LIMIT} of {formatCount(screens.length)} nodes
              </Badge>
            ) : null
          }
        />
        <CardBody className="p-0">
          <NavigationGraph
            screens={screens}
            onSelect={setActive}
            limit={GRAPH_LIMIT}
          />
        </CardBody>
      </Card>

      <div>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Screen gallery</h2>
            <p className="mt-0.5 text-xs text-muted">
              Select a screen for its element inventory and outgoing transitions.
            </p>
          </div>
          <span className="text-2xs text-muted">
            {formatCount(screens.length)} screen{screens.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {screens.map((screen) => (
            <button
              key={screen.id}
              type="button"
              onClick={() => setActive(screen)}
              className="group overflow-hidden rounded-xl border border-line bg-surface text-left shadow-panel transition-colors hover:border-line-strong focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <div className="relative aspect-video w-full overflow-hidden border-b border-line bg-surface-2">
                {screen.screenshot_path ? (
                  <EvidenceImage
                    path={screen.screenshot_path}
                    alt={`Screenshot of ${screen.title || screen.path}`}
                    className="h-full w-full rounded-none border-0"
                    imgClassName="transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-muted">
                    <ScanEye className="h-4 w-4" aria-hidden="true" />
                    <span className="text-2xs">No screenshot captured</span>
                  </div>
                )}
                <span className="absolute right-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-2xs font-medium tabular text-white">
                  depth {screen.depth}
                </span>
              </div>
              <div className="p-3">
                <p className="truncate text-xs font-semibold">{screen.title || screen.path}</p>
                <p className="mt-0.5 truncate font-mono text-2xs text-muted">{screen.path}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="gap-1">
                    <MousePointerClick className="h-2.5 w-2.5" aria-hidden="true" />
                    {formatCount(screen.elements?.length ?? 0)} elements
                  </Badge>
                  <Badge variant="outline" className="gap-1">
                    <Eye className="h-2.5 w-2.5" aria-hidden="true" />
                    {formatCount(screen.visit_count)} visits
                  </Badge>
                  <Badge variant="outline" className="gap-1">
                    <ArrowRight className="h-2.5 w-2.5" aria-hidden="true" />
                    {formatCount(screen.transitions?.length ?? 0)}
                  </Badge>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      <ScreenDialog screen={active} onClose={() => setActive(null)} />
    </div>
  );
}

function SummaryStat({
  label,
  value,
  icon,
  hint,
}: {
  label: string;
  value: number | null | undefined;
  icon: ReactNode;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3.5 shadow-panel">
      <p className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wide text-muted">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tabular" title={hint}>
        {value === null || value === undefined ? <Dash /> : formatCount(value)}
      </p>
    </div>
  );
}

function NavigationGraph({
  screens,
  onSelect,
  limit,
}: {
  screens: Screen[];
  onSelect: (screen: Screen) => void;
  limit: number;
}) {
  const visible = screens.slice(0, limit);
  const nodeWidth = 150;
  const nodeHeight = 34;
  const hGap = 48;
  const vGap = 22;

  const layers = useMemo(() => {
    const map = new Map<number, Screen[]>();
    for (const screen of visible) {
      const depth = Number.isFinite(screen.depth) ? Math.max(0, screen.depth) : 0;
      const list = map.get(depth) ?? [];
      list.push(screen);
      map.set(depth, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.path || "").localeCompare(b.path || ""));
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [visible]);

  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number; screen: Screen }>();
    layers.forEach(([, list], layerIndex) => {
      list.forEach((screen, rowIndex) => {
        map.set(screen.path, {
          x: 16 + layerIndex * (nodeWidth + hGap),
          y: 30 + rowIndex * (nodeHeight + vGap),
          screen,
        });
      });
    });
    return map;
  }, [layers]);

  const maxRows = layers.reduce((max, [, list]) => Math.max(max, list.length), 1);
  const width = Math.max(560, 16 + layers.length * (nodeWidth + hGap));
  const height = Math.max(200, 30 + maxRows * (nodeHeight + vGap));

  const edges = useMemo(() => {
    const result: Array<{
      key: string;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      label: string;
    }> = [];
    visible.forEach((screen) => {
      const from = positions.get(screen.path);
      for (const transition of screen.transitions ?? []) {
        const to = positions.get(transition.to);
        if (!from || !to) continue;
        result.push({
          key: `${screen.id}-${transition.to}-${transition.label}`,
          fromX: from.x + nodeWidth,
          fromY: from.y + nodeHeight / 2,
          toX: to.x,
          toY: to.y + nodeHeight / 2,
          label: transition.label,
        });
      }
    });
    return result.slice(0, 120);
  }, [visible, positions]);

  if (visible.length === 0) {
    return <p className="p-6 text-center text-xs text-muted">No nodes to draw.</p>;
  }

  return (
    <div className="overflow-x-auto p-3">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label="Screen navigation graph"
        className="max-w-none"
      >
        <defs>
          <marker
            id="explorer-arrow"
            markerWidth="6"
            markerHeight="6"
            refX="5"
            refY="3"
            orient="auto"
          >
            <path d="M0,0 L6,3 L0,6 Z" fill="rgb(var(--line-strong))" />
          </marker>
        </defs>
        {layers.map(([depth]) => (
          <text
            key={depth}
            x={16 + layers.findIndex(([value]) => value === depth) * (nodeWidth + hGap)}
            y={18}
            className="fill-[rgb(var(--faint))] text-[10px] uppercase"
          >
            depth {depth}
          </text>
        ))}
        {edges.map((edge) => {
          const midX = (edge.fromX + edge.toX) / 2;
          return (
            <g key={edge.key}>
              <path
                d={`M ${edge.fromX} ${edge.fromY} C ${midX} ${edge.fromY}, ${midX} ${edge.toY}, ${edge.toX} ${edge.toY}`}
                fill="none"
                stroke="rgb(var(--line-strong))"
                strokeWidth="1"
                markerEnd="url(#explorer-arrow)"
              />
            </g>
          );
        })}
        {Array.from(positions.values()).map(({ x, y, screen }) => (
          <g
            key={screen.id}
            role="button"
            tabIndex={0}
            aria-label={`Open screen ${screen.title || screen.path}`}
            onClick={() => onSelect(screen)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(screen);
              }
            }}
            className="cursor-pointer outline-none focus-visible:[&>rect]:stroke-[rgb(var(--accent))]"
          >
            <rect
              x={x}
              y={y}
              width={nodeWidth}
              height={nodeHeight}
              rx={6}
              fill="rgb(var(--surface))"
              stroke="rgb(var(--line-strong))"
              strokeWidth="1"
            />
            <text
              x={x + 8}
              y={y + 14}
              className="fill-[rgb(var(--fg))] text-[10px] font-medium"
            >
              {(screen.title || screen.path).slice(0, 22)}
              {(screen.title || screen.path).length > 22 ? "…" : ""}
            </text>
            <text
              x={x + 8}
              y={y + 26}
              className="fill-[rgb(var(--muted))] font-mono text-[9px]"
            >
              {screen.path.slice(0, 24)}
              {screen.path.length > 24 ? "…" : ""}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function ScreenDialog({ screen, onClose }: { screen: Screen | null; onClose: () => void }) {
  if (!screen) return null;
  return (
    <Dialog
      open={screen !== null}
      onClose={onClose}
      title={screen.title || screen.path}
      description={
        <span className="font-mono">
          {screen.path} · {screen.activity || "No activity name"}
        </span>
      }
      side="right"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">Depth {screen.depth}</Badge>
          <Badge variant="outline">{formatCount(screen.visit_count)} visits</Badge>
          <Badge variant="outline">
            {formatCount(screen.elements?.length ?? 0)} elements
          </Badge>
          <Badge variant="outline">
            {formatCount(screen.transitions?.length ?? 0)} transitions
          </Badge>
        </div>

        <EvidenceImage
          path={screen.screenshot_path}
          alt={`Screenshot of ${screen.title || screen.path}`}
          className="aspect-video w-full"
        />

        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Elements
          </h3>
          {screen.elements?.length ? (
            <div className="overflow-hidden rounded-lg border border-line">
              <TableWrap>
                <THead>
                  <TR>
                    <TH>Role</TH>
                    <TH>Name</TH>
                    <TH>Test ID</TH>
                    <TH>Tag</TH>
                  </TR>
                </THead>
                <TBody>
                  {screen.elements.map((element, index) => (
                    <TR key={`${element.role}-${element.name}-${index}`}>
                      <TD className="font-mono text-2xs">{element.role || "—"}</TD>
                      <TD className="text-xs">{element.name || "—"}</TD>
                      <TD className="font-mono text-2xs text-muted">
                        {element.test_id ?? <Dash reason="No test id exposed." />}
                      </TD>
                      <TD className="font-mono text-2xs text-muted">{element.tag || "—"}</TD>
                    </TR>
                  ))}
                </TBody>
              </TableWrap>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-line px-3 py-4 text-xs text-muted">
              No elements captured for this screen.
            </p>
          )}
        </div>

        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Transitions
          </h3>
          {screen.transitions?.length ? (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {screen.transitions.map((transition, index) => (
                <li
                  key={`${transition.from}-${transition.to}-${index}`}
                  className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs"
                >
                  <span className="font-mono text-2xs text-muted">{transition.from}</span>
                  <ArrowRight className="h-3 w-3 text-faint" aria-hidden="true" />
                  <span className="font-mono text-2xs">{transition.to}</span>
                  {transition.label ? (
                    <Badge variant="neutral" className="ml-auto">
                      {transition.label}
                    </Badge>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-line px-3 py-4 text-xs text-muted">
              No outgoing transitions recorded from this screen.
            </p>
          )}
        </div>

        <p className="rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-2xs leading-4 text-muted">
          Discovered screens only. The crawler may stop early because of exploration budgets or
          unreachable states; absence here does not prove a screen is unreachable.
        </p>
      </div>
    </Dialog>
  );
}
