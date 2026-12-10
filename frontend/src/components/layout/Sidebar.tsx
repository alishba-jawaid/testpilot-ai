import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bug,
  FileText,
  FlaskConical,
  FolderKanban,
  Gauge,
  LayoutDashboard,
  Moon,
  PlayCircle,
  Radar,
  Settings,
  Sun,
  TriangleAlert,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useProjects } from "@/lib/hooks";
import { useSelectedProject } from "@/lib/project";
import { useTheme } from "@/lib/theme";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

function navClass({ isActive }: { isActive: boolean }): string {
  return cn(
    "group flex h-8 items-center gap-2.5 rounded-md px-2 text-xs font-medium transition-colors",
    isActive
      ? "bg-surface-2 text-fg"
      : "text-muted hover:bg-surface-2/70 hover:text-fg",
  );
}

function NavRow({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <NavLink to={item.to} end={item.end} className={navClass} onClick={onNavigate}>
      {({ isActive }) => (
        <>
          <Icon
            className={cn("h-3.5 w-3.5 shrink-0", isActive ? "text-accent" : "text-faint")}
            aria-hidden="true"
          />
          <span className="truncate">{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { data: projects, isLoading } = useProjects();
  const { projectId, setProjectId } = useSelectedProject();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const projectItems: NavItem[] = projectId
    ? [
        { to: `/projects/${projectId}`, label: "Project overview", icon: Gauge, end: true },
        { to: `/projects/${projectId}/explorer`, label: "Explorer", icon: Radar },
        { to: `/projects/${projectId}/requirements`, label: "Requirements", icon: FileText },
        { to: `/projects/${projectId}/tests`, label: "Tests", icon: FlaskConical },
        {
          to: `/projects/${projectId}/edge-cases`,
          label: "Edge case lab",
          icon: TriangleAlert,
        },
        {
          to: `/projects/${projectId}/executions`,
          label: "Executions",
          icon: PlayCircle,
        },
        { to: `/projects/${projectId}/defects`, label: "Defects", icon: Bug },
      ]
    : [];

  function handleProjectChange(value: string) {
    const next = Number(value);
    if (!Number.isInteger(next) || next <= 0) return;
    setProjectId(next);
    const match = location.pathname.match(/^\/projects\/\d+(\/.*)?$/);
    if (match) {
      navigate(`/projects/${next}${match[1] ?? ""}`);
    }
    onNavigate?.();
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-line px-4">
        <NavLink
          to="/"
          className="flex items-center gap-2 rounded-md text-fg"
          onClick={onNavigate}
          aria-label="TestPilot AI home"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-accent-fg">
            <Radar className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="flex items-baseline gap-1.5">
            <span className="text-sm font-semibold tracking-tight">TestPilot</span>
            <span className="rounded border border-accent/30 bg-accent-soft px-1 py-px text-[10px] font-semibold leading-3 text-accent">
              AI
            </span>
          </span>
        </NavLink>
        <button
          type="button"
          onClick={onNavigate}
          className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="border-b border-line px-3 py-3">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-2xs font-medium uppercase tracking-wide text-muted">
            Project
          </span>
          <NavLink
            to="/projects"
            className="text-2xs text-muted underline-offset-2 hover:text-fg hover:underline"
            onClick={onNavigate}
          >
            Manage
          </NavLink>
        </div>
        {isLoading ? (
          <Skeleton className="h-9 w-full" />
        ) : projects?.length ? (
          <Select
            aria-label="Switch project"
            hideLabel
            value={projectId ? String(projectId) : ""}
            onChange={(event) => handleProjectChange(event.target.value)}
            placeholder="Select a project"
            options={projects.map((project) => ({
              value: String(project.id),
              label: `${project.name}${project.archived ? " (archived)" : ""}`,
            }))}
            className="h-8 text-xs"
          />
        ) : (
          <NavLink
            to="/projects"
            onClick={onNavigate}
            className="flex items-center gap-2 rounded-lg border border-dashed border-line-strong px-2.5 py-2 text-xs text-muted hover:border-line hover:text-fg"
          >
            <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
            No projects — create one
          </NavLink>
        )}
      </div>

      <nav
        aria-label="Primary"
        className="flex-1 overflow-y-auto px-2 py-3"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a")) onNavigate?.();
        }}
      >
        <p className="px-2 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-faint">
          Workspace
        </p>
        <div className="space-y-0.5">
          <NavRow item={{ to: "/", label: "Overview", icon: LayoutDashboard, end: true }} />
          <NavRow item={{ to: "/projects", label: "Projects", icon: FolderKanban }} />
          <NavRow item={{ to: "/settings", label: "Settings", icon: Settings }} />
        </div>

        {projectId ? (
          <>
            <p className="px-2 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-wider text-faint">
              Project
            </p>
            <div className="space-y-0.5">
              {projectItems.map((item) => (
                <NavRow key={item.to} item={item} />
              ))}
            </div>
          </>
        ) : null}
      </nav>

      <div className="border-t border-line p-3">
        <div
          role="group"
          aria-label="Color theme"
          className="flex items-center rounded-lg border border-line bg-surface-2/60 p-0.5"
        >
          <button
            type="button"
            onClick={() => setTheme("light")}
            aria-pressed={theme === "light"}
            className={cn(
              "flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md text-2xs font-medium transition-colors",
              theme === "light"
                ? "bg-surface text-fg shadow-panel"
                : "text-muted hover:text-fg",
            )}
          >
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            Light
          </button>
          <button
            type="button"
            onClick={() => setTheme("dark")}
            aria-pressed={theme === "dark"}
            className={cn(
              "flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md text-2xs font-medium transition-colors",
              theme === "dark"
                ? "bg-surface text-fg shadow-panel"
                : "text-muted hover:text-fg",
            )}
          >
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            Dark
          </button>
        </div>
        <p className="mt-2 px-1 text-[10px] leading-4 text-faint">
          QA automation workspace · local API
        </p>
      </div>
    </div>
  );
}

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return <SidebarContent onNavigate={onNavigate} />;
}
