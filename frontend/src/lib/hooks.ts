import { api, asList } from "@/lib/api";
import type {
  Defect,
  EdgeCase,
  Metrics,
  Project,
  ProviderSettings,
  Requirement,
  Run,
  Screen,
  Test,
  Workflow,
} from "@/lib/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export const qk = {
  projects: ["projects"] as const,
  project: (id: number) => ["project", id] as const,
  requirements: (id: number) => ["requirements", id] as const,
  screens: (id: number) => ["screens", id] as const,
  tests: (id: number, filters: TestFilters) => ["tests", id, filters] as const,
  testCode: (id: number) => ["test-code", id] as const,
  edgeCases: (id: number) => ["edge-cases", id] as const,
  metrics: (id: number) => ["metrics", id] as const,
  defects: (id: number) => ["defects", id] as const,
  runs: (id: number) => ["runs", id] as const,
  run: (id: number) => ["run", id] as const,
  workflow: (id: number) => ["workflow", id] as const,
  provider: ["provider"] as const,
};

export interface TestFilters {
  review_status?: string;
  risk_level?: string;
  q?: string;
}

const TERMINAL_WORKFLOW = new Set(["completed", "failed", "cancelled"]);
const TERMINAL_RUN = new Set([
  "completed",
  "complete",
  "failed",
  "failure",
  "cancelled",
  "canceled",
  "error",
  "passed",
  "aborted",
]);

export function isTerminalWorkflow(status: string | undefined | null): boolean {
  return !!status && TERMINAL_WORKFLOW.has(status);
}

export function isTerminalRunStatus(status: string | undefined | null): boolean {
  return !!status && TERMINAL_RUN.has(status);
}

export function isRunActive(run: Run): boolean {
  if (run.finished_at) return false;
  return !isTerminalRunStatus(run.status);
}

export function useProjects() {
  return useQuery({
    queryKey: qk.projects,
    queryFn: async () => asList<Project>(await api.listProjects()),
    staleTime: 30_000,
  });
}

export function useProject(id: number | null) {
  return useQuery({
    queryKey: qk.project(id ?? 0),
    queryFn: async () => (await api.getProject(id as number)) as Project,
    enabled: id !== null,
    staleTime: 30_000,
  });
}

export function useRequirements(projectId: number | null) {
  return useQuery({
    queryKey: qk.requirements(projectId ?? 0),
    queryFn: async () => asList<Requirement>(await api.requirements(projectId as number)),
    enabled: projectId !== null,
    staleTime: 15_000,
  });
}

export function useScreens(projectId: number | null) {
  return useQuery({
    queryKey: qk.screens(projectId ?? 0),
    queryFn: async () => asList<Screen>(await api.screens(projectId as number)),
    enabled: projectId !== null,
    staleTime: 30_000,
  });
}

export function useTests(
  projectId: number | null,
  filters: TestFilters,
  options?: { enabled?: boolean },
) {
  return useQuery<Test[]>({
    queryKey: qk.tests(projectId ?? 0, filters),
    queryFn: async () => asList<Test>(await api.tests(projectId as number, filters)),
    enabled: projectId !== null && (options?.enabled ?? true),
    staleTime: 15_000,
  });
}

export function useEdgeCases(projectId: number | null) {
  return useQuery({
    queryKey: qk.edgeCases(projectId ?? 0),
    queryFn: async () => asList<EdgeCase>(await api.edgeCases(projectId as number)),
    enabled: projectId !== null,
    staleTime: 30_000,
  });
}

export function useMetrics(projectId: number | null) {
  return useQuery({
    queryKey: qk.metrics(projectId ?? 0),
    queryFn: async () => (await api.metrics(projectId as number)) as Metrics,
    enabled: projectId !== null,
    staleTime: 15_000,
  });
}

export function useDefects(projectId: number | null) {
  return useQuery({
    queryKey: qk.defects(projectId ?? 0),
    queryFn: async () => asList<Defect>(await api.defects(projectId as number)),
    enabled: projectId !== null,
    staleTime: 15_000,
  });
}

export function useRuns(projectId: number | null) {
  return useQuery({
    queryKey: qk.runs(projectId ?? 0),
    queryFn: async () => asList<Run>(await api.runs(projectId as number)),
    enabled: projectId !== null,
    staleTime: 10_000,
    refetchInterval: (query) => {
      const runs = query.state.data as Run[] | undefined;
      if (!runs || runs.length === 0) return false;
      return runs.some(isRunActive) ? 2000 : false;
    },
  });
}

export function useRun(runId: number | null) {
  return useQuery({
    queryKey: qk.run(runId ?? 0),
    queryFn: async () => (await api.run(runId as number)) as Run,
    enabled: runId !== null,
    staleTime: 5_000,
    refetchInterval: (query) => {
      const run = query.state.data as Run | undefined;
      if (!run) return false;
      return isRunActive(run) ? 2000 : false;
    },
  });
}

export function useWorkflow(workflowId: number | null) {
  return useQuery({
    queryKey: qk.workflow(workflowId ?? 0),
    queryFn: async () => (await api.workflow(workflowId as number)) as Workflow,
    enabled: workflowId !== null,
    staleTime: 0,
    refetchInterval: (query) => {
      const workflow = query.state.data as Workflow | undefined;
      if (!workflow) return 2000;
      return isTerminalWorkflow(workflow.status) ? false : 2000;
    },
  });
}

export function useProvider() {
  return useQuery({
    queryKey: qk.provider,
    queryFn: async () => (await api.provider()) as ProviderSettings,
    staleTime: 60_000,
  });
}

export function useTestCode(testId: number | null) {
  return useQuery({
    queryKey: qk.testCode(testId ?? 0),
    queryFn: () => api.testCode(testId as number),
    enabled: testId !== null,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useSeedDemo() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => (await api.seedDemo()) as Project,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: qk.projects });
    },
  });
}

export function useCreateProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: Parameters<typeof api.createProject>[0]) =>
      (await api.createProject(body)) as Project,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: qk.projects });
    },
  });
}

export function useUpdateProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: number; body: Record<string, unknown> }) =>
      (await api.updateProject(id, body)) as Project,
    onSuccess: (_data, variables) => {
      void client.invalidateQueries({ queryKey: qk.projects });
      void client.invalidateQueries({ queryKey: qk.project(variables.id) });
    },
  });
}

export function useUpdateTest(projectId: number | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, review_status }: { id: number; review_status: string }) =>
      (await api.updateTest(id, review_status)) as Test,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["tests"] });
      if (projectId !== null) {
        void client.invalidateQueries({ queryKey: qk.metrics(projectId) });
        void client.invalidateQueries({ queryKey: qk.project(projectId) });
      }
    },
  });
}

export function useUpdateDefect(projectId: number | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, adjudication }: { id: number; adjudication: string }) =>
      (await api.updateDefect(id, adjudication)) as Defect,
    onSuccess: () => {
      if (projectId !== null) {
        void client.invalidateQueries({ queryKey: qk.defects(projectId) });
        void client.invalidateQueries({ queryKey: qk.metrics(projectId) });
      }
    },
  });
}

export function useCreateWorkflow() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) =>
      (await api.createWorkflow(body)) as Workflow,
    onSuccess: (workflow) => {
      client.setQueryData(qk.workflow(workflow.id), workflow);
      void client.invalidateQueries({ queryKey: qk.runs(workflow.project_id) });
    },
  });
}

export function useWorkflowAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      action,
    }: {
      id: number;
      action: "pause" | "resume" | "cancel";
    }) => (await api.workflowAction(id, action)) as Workflow,
    onSuccess: (workflow) => {
      client.setQueryData(qk.workflow(workflow.id), workflow);
      void client.invalidateQueries({ queryKey: qk.runs(workflow.project_id) });
    },
  });
}

export function useApproveWorkflow(projectId: number | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, decisions }: { id: number; decisions: unknown[] }) =>
      (await api.approveWorkflow(id, decisions)) as Workflow,
    onSuccess: (workflow) => {
      client.setQueryData(qk.workflow(workflow.id), workflow);
      void client.invalidateQueries({ queryKey: ["tests"] });
      if (projectId !== null) {
        void client.invalidateQueries({ queryKey: qk.metrics(projectId) });
      }
    },
  });
}

export function useUpdateProvider() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) =>
      (await api.updateProvider(body)) as ProviderSettings,
    onSuccess: (settings) => {
      client.setQueryData(qk.provider, (previous: ProviderSettings | undefined) => ({
        ...previous,
        ...settings,
        // PUT is specified without has_key; preserve known key presence if absent.
        has_key:
          typeof settings.has_key === "boolean"
            ? settings.has_key
            : (previous?.has_key ?? false),
      }));
    },
  });
}

export function githubishError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "An unexpected error occurred.";
}
