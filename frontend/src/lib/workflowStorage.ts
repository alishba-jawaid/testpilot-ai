const PREFIX = "testpilot.workflow.";

export function readActiveWorkflowId(projectId: number): number | null {
  try {
    const raw = sessionStorage.getItem(`${PREFIX}${projectId}`);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function storeActiveWorkflowId(projectId: number, workflowId: number): void {
  try {
    sessionStorage.setItem(`${PREFIX}${projectId}`, String(workflowId));
  } catch {
    // storage unavailable
  }
}

export function clearActiveWorkflowId(projectId: number): void {
  try {
    sessionStorage.removeItem(`${PREFIX}${projectId}`);
  } catch {
    // storage unavailable
  }
}
