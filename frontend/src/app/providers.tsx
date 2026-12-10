import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  ThemeContext,
  applyTheme,
  readStoredTheme,
  type Theme,
} from "@/lib/theme";
import {
  ProjectContext,
  PROJECT_STORAGE_KEY,
  readStoredProjectId,
  storeProjectId,
} from "@/lib/project";
import { THEME_STORAGE_KEY } from "@/lib/theme";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
    mutations: {
      retry: 0,
    },
  },
});

export { PROJECT_STORAGE_KEY };

export function AppProviders({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme());
  const [projectId, setProjectIdState] = useState<number | null>(() =>
    readStoredProjectId(),
  );

  useEffect(() => {
    applyTheme(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // storage unavailable
    }
  }, [theme]);

  const setTheme = useCallback((next: Theme) => setThemeState(next), []);
  const toggleTheme = useCallback(
    () => setThemeState((current) => (current === "dark" ? "light" : "dark")),
    [],
  );

  const setProjectId = useCallback((id: number | null) => {
    setProjectIdState(id);
    storeProjectId(id);
  }, []);

  const themeValue = useMemo(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme],
  );
  const projectValue = useMemo(
    () => ({ projectId, setProjectId }),
    [projectId, setProjectId],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeContext.Provider value={themeValue}>
        <ProjectContext.Provider value={projectValue}>{children}</ProjectContext.Provider>
      </ThemeContext.Provider>
    </QueryClientProvider>
  );
}
