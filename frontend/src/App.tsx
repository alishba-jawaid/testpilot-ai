import { Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { ProjectLayout } from "@/components/layout/ProjectLayout";
import { OverviewPage } from "@/pages/Overview";
import { ProjectsPage } from "@/pages/Projects";
import { ProjectDetailPage } from "@/pages/ProjectDetail";
import { ExplorerPage } from "@/pages/Explorer";
import { RequirementsPage } from "@/pages/Requirements";
import { TestsPage } from "@/pages/Tests";
import { EdgeCasesPage } from "@/pages/EdgeCases";
import { ExecutionsPage } from "@/pages/Executions";
import { RunDetailPage } from "@/pages/RunDetail";
import { DefectsPage } from "@/pages/Defects";
import { SettingsPage } from "@/pages/Settings";
import { NotFoundPage } from "@/pages/NotFound";

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<OverviewPage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="projects/:id" element={<ProjectLayout />}>
          <Route index element={<ProjectDetailPage />} />
          <Route path="explorer" element={<ExplorerPage />} />
          <Route path="requirements" element={<RequirementsPage />} />
          <Route path="tests" element={<TestsPage />} />
          <Route path="edge-cases" element={<EdgeCasesPage />} />
          <Route path="executions" element={<ExecutionsPage />} />
          <Route path="executions/:runId" element={<RunDetailPage />} />
          <Route path="defects" element={<DefectsPage />} />
        </Route>
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
