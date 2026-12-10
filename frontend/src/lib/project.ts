import { createContext, useContext } from "react";

export const PROJECT_STORAGE_KEY = "testpilot.projectId";

interface ProjectContextValue {
  projectId: number | null;
  setProjectId: (id: number | null) => void;
}

export const ProjectContext = createContext<ProjectContextValue | null>(null);

export function useSelectedProject(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useSelectedProject must be used inside a ProjectProvider");
  return ctx;
}

export function readStoredProjectId(): number | null {
  try {
    const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function storeProjectId(id: number | null): void {
  try {
    if (id === null) localStorage.removeItem(PROJECT_STORAGE_KEY);
    else localStorage.setItem(PROJECT_STORAGE_KEY, String(id));
  } catch {
    // storage unavailable
  }
}
