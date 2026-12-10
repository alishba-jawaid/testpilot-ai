import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Menu, Moon, Radar, Sun } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { useProjects } from "@/lib/hooks";
import { useSelectedProject } from "@/lib/project";
import { useTheme } from "@/lib/theme";
import { Button } from "@/components/ui/Button";

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrollKey, setScrollKey] = useState(0);
  const location = useLocation();
  const { projectId, setProjectId } = useSelectedProject();
  const { data: projects } = useProjects();
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    if (projectId !== null || !projects?.length) return;
    const first = projects.find((project) => !project.archived) ?? projects[0];
    if (first) setProjectId(first.id);
  }, [projectId, projects, setProjectId]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function closeMobile() {
    setMobileOpen(false);
    setScrollKey((value) => value + 1);
  }

  return (
    <div className="min-h-screen bg-bg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-accent-fg"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] border-r border-line bg-surface lg:block">
        <Sidebar />
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-surface/90 px-4 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Open navigation"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </Button>
          <span className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent text-accent-fg">
              <Radar className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            TestPilot
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
      </header>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 animate-fade-in bg-black/40"
            onClick={closeMobile}
            aria-hidden="true"
          />
          <div
            id="mobile-navigation"
            className="animate-fade-in absolute inset-y-0 left-0 w-[280px] border-r border-line bg-surface shadow-pop"
          >
            <Sidebar onNavigate={closeMobile} key={scrollKey} />
          </div>
        </div>
      ) : null}

      <div className="lg:pl-[264px]">
        <main id="main-content" className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
