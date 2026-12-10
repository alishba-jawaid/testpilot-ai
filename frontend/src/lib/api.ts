/** Every fetch goes through here. Base URL is configurable via VITE_API_URL. */

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api/v1";

export class ApiError extends Error {
  status: number;
  detail: unknown;
  requestId?: string;

  constructor(status: number, message: string, detail?: unknown, requestId?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.requestId = requestId;
  }
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body) headers.set("Content-Type", "application/json");
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers,
    });
  } catch (err) {
    throw new ApiError(
      0,
      "Could not reach the TestPilot API. Is the backend running?",
      err,
    );
  }

  const body = await parseBody(res);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let requestId: string | undefined;
    if (body && typeof body === "object" && "detail" in body) {
      const detail = (body as { detail: unknown }).detail;
      if (typeof detail === "string") message = detail;
      else if (Array.isArray(detail)) {
        const parts = detail
          .map((d) =>
            d && typeof d === "object" && "msg" in d
              ? String((d as { msg: unknown }).msg)
              : null,
          )
          .filter(Boolean);
        if (parts.length) message = parts.join("; ");
      }
    } else if (body && typeof body === "object" && "error" in body) {
      const error = (body as { error?: { message?: unknown; request_id?: unknown } }).error;
      if (typeof error?.message === "string") message = error.message;
      if (typeof error?.request_id === "string") requestId = error.request_id;
    } else if (typeof body === "string" && body.trim()) {
      message = body;
    }
    throw new ApiError(res.status, message, body, requestId);
  }
  return body as T;
}

async function requestText(path: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, { headers: { Accept: "text/plain" } });
  } catch (err) {
    throw new ApiError(0, "Could not reach the TestPilot API.", err);
  }
  const text = await res.text();
  if (!res.ok) {
    throw new ApiError(res.status, text.trim() || `Request failed (${res.status})`, text);
  }
  return text;
}

/** Tolerates either a bare array or a common list envelope without inventing fields. */
export function asList<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === "object") {
    for (const key of ["items", "results", "data"]) {
      const candidate = (value as Record<string, unknown>)[key];
      if (Array.isArray(candidate)) return candidate as T[];
    }
  }
  return [];
}

export const api = {
  baseUrl: BASE_URL,

  listProjects: () => request<unknown>("/projects"),
  createProject: (body: {
    name: string;
    slug: string;
    description: string;
    platform: "web" | "android";
    package_name: string | null;
    app_version: string;
    target_url: string;
  }) => request<unknown>("/projects", { method: "POST", body: JSON.stringify(body) }),
  getProject: (id: number) => request<unknown>(`/projects/${id}`),
  updateProject: (id: number, body: Record<string, unknown>) =>
    request<unknown>(`/projects/${id}`, { method: "PATCH", body: JSON.stringify(body) }),

  requirements: (id: number) => request<unknown>(`/projects/${id}/requirements`),
  screens: (id: number) => request<unknown>(`/projects/${id}/screens`),
  tests: (
    id: number,
    filters?: { review_status?: string; risk_level?: string; q?: string },
  ) => {
    const params = new URLSearchParams();
    if (filters?.review_status) params.set("review_status", filters.review_status);
    if (filters?.risk_level) params.set("risk_level", filters.risk_level);
    if (filters?.q) params.set("q", filters.q);
    const qs = params.toString();
    return request<unknown>(`/projects/${id}/tests${qs ? `?${qs}` : ""}`);
  },
  testCode: (id: number) => requestText(`/tests/${id}/code`),
  updateTest: (id: number, review_status: string) =>
    request<unknown>(`/tests/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ review_status }),
    }),

  edgeCases: (id: number) => request<unknown>(`/projects/${id}/edge-cases`),
  metrics: (id: number) => request<unknown>(`/projects/${id}/metrics/overview`),
  defects: (id: number) => request<unknown>(`/projects/${id}/defects`),
  updateDefect: (id: number, adjudication: string) =>
    request<unknown>(`/defects/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ adjudication }),
    }),

  createWorkflow: (body: Record<string, unknown>) =>
    request<unknown>("/workflows", { method: "POST", body: JSON.stringify(body) }),
  workflow: (id: number) => request<unknown>(`/workflows/${id}`),
  approveWorkflow: (id: number, decisions: unknown[]) =>
    request<unknown>(`/workflows/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ decisions }),
    }),
  workflowAction: (id: number, action: "pause" | "resume" | "cancel") =>
    request<unknown>(`/workflows/${id}/${action}`, { method: "POST" }),

  runs: (id: number) => request<unknown>(`/projects/${id}/runs`),
  run: (id: number) => request<unknown>(`/runs/${id}`),

  provider: () => request<unknown>("/settings/provider"),
  updateProvider: (body: Record<string, unknown>) =>
    request<unknown>("/settings/provider", {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  seedDemo: () => request<unknown>("/demo/seed", { method: "POST" }),
};

/** Relative evidence paths are served from /evidence/. Absolute paths pass through. */
export function evidenceUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^(https?:)?\/\//i.test(path) || /^data:/i.test(path)) return path;
  if (path.startsWith("/")) return path;
  return `/evidence/${path.replace(/^\.?\//, "")}`;
}
