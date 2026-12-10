/** API contract types — frozen. Do not extend with invented fields. */

export type Rates = number | null;

export interface Project {
  id: number;
  slug: string;
  name: string;
  description: string;
  platform: "web" | "android";
  package_name: string | null;
  app_version: string;
  target_url: string;
  archived: boolean;
  counts: { requirements: number; tests: number; defects: number };
}

export interface Requirement {
  id: number;
  key: string;
  title: string;
  story: string;
  acceptance_criteria: string[];
  type: string;
  risk: string;
  status: string;
  ambiguity_flags: string[];
  assumptions: string[];
  linked_test_count: number;
}

export interface ScreenElement {
  role: string;
  name: string;
  test_id: string | null;
  tag: string;
}

export interface Screen {
  id: number;
  path: string;
  title: string;
  activity: string;
  elements: ScreenElement[];
  screenshot_path: string | null;
  transitions: { from: string; to: string; label: string }[];
  visit_count: number;
  depth: number;
}

export interface Step {
  action: string;
  target: string | null;
  value: string | null;
  expected: string | null;
}

export type ReviewStatus = "draft" | "approved" | "rejected";

export interface Test {
  id: number;
  key: string;
  title: string;
  description: string;
  requirement_keys: string[];
  feature: string;
  category: string;
  technique: string;
  priority: string;
  risk_level: string;
  preconditions: string[];
  test_data: Record<string, unknown>;
  steps: Step[];
  expected_final: string;
  automation_feasible: boolean;
  assumptions: string[];
  review_status: ReviewStatus;
  automation: Step[] | null;
  last_status: string | null;
}

export interface EdgeCase {
  id: number;
  key: string;
  title: string;
  category: string;
  risk: string;
  risk_score: number;
  rationale: string;
  impact: string;
  probability: string;
  proposed_test: string;
  automation_feasible: boolean;
  requirement_keys: string[];
  status: string;
}

export type WorkflowStatus =
  | "queued"
  | "running"
  | "paused"
  | "awaiting_approval"
  | "completed"
  | "failed"
  | "cancelled";

export interface NodeRun {
  node: string;
  status: string;
  duration_ms: number;
  tokens: number;
  error: string | null;
}

export interface Workflow {
  id: number;
  project_id: number;
  status: WorkflowStatus;
  current_node: string | null;
  paused_reason: string | null;
  auto_approve: boolean;
  tokens_used: number;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  node_runs: NodeRun[];
}

export type RunStatus = string;

export interface Run {
  id: number;
  project_id: number;
  status: RunStatus;
  device: Record<string, unknown>;
  app_version: string;
  scheduled: number;
  summary: Record<string, unknown>;
  started_at: string;
  finished_at: string | null;
  results: Result[];
}

export interface ResultStep {
  index: number;
  action: string;
  status: string;
  expected: string | null;
  actual: string | null;
  screenshot_path: string | null;
  log: string | null;
}

export interface Result {
  id: number;
  test_case_id: number;
  test_key: string;
  title: string;
  attempt: number;
  status:
    | "passed"
    | "failed"
    | "blocked"
    | "skipped"
    | "error"
    | "not_run"
    | "passed_after_retry";
  duration_ms: number;
  first_attempt: boolean;
  failure_category: string | null;
  failure_summary: string | null;
  evidence: { screenshots: string[] };
  steps: ResultStep[];
}

export interface DefectEvidence {
  screenshots?: string[];
  logs?: string[];
}

export type DefectSeverity = "low" | "medium" | "high" | "critical";
export type Adjudication = "pending" | "confirmed" | "rejected" | "duplicate";

export interface Defect {
  id: number;
  key: string;
  summary: string;
  description: string;
  feature: string;
  severity: DefectSeverity;
  priority: string;
  status: string;
  adjudication: Adjudication;
  steps: string[];
  expected: string;
  actual: string;
  root_cause: string;
  confidence: string;
  next_action: string;
  evidence: DefectEvidence;
  test_case_id: number | null;
  requirement_keys: string[];
}

export type ReadinessStatus = "ready" | "at_risk" | "not_ready";

export interface Metrics {
  pass_rate: Rates;
  first_attempt_pass_rate: Rates;
  completion_rate: Rates;
  requirements_coverage: Rates;
  requirements_execution_coverage: Rates;
  automation_coverage: Rates;
  screen_coverage: Rates;
  flake_rate: Rates;
  recall: Rates;
  precision: Rates;
  counts: {
    passed: number;
    failed: number;
    blocked: number;
    skipped: number;
    error: number;
    not_run: number;
    total_tests: number;
    requirements: number;
    defects_open: number;
    defects_critical: number;
  };
  severity_distribution: { low: number; medium: number; high: number; critical: number };
  avg_duration_ms: number;
  release_readiness: { status: ReadinessStatus; reasons: string[] };
  trend: { date: string; pass_rate: Rates; executed: number }[];
}

export interface ProviderSettings {
  name: string;
  kind: string;
  model: string;
  base_url: string | null;
  temperature: number;
  has_key: boolean;
  budgets: {
    max_llm_calls: number;
    max_tokens: number;
    max_exploration_steps: number;
  };
}

export type ProviderSettingsInput = Omit<ProviderSettings, "has_key">;

export interface WorkflowSelection {
  mode: "all_approved" | "ids";
  ids?: number[];
}

export interface WorkflowCreateInput {
  project_id: number;
  auto_approve?: boolean;
  selection?: WorkflowSelection;
}

export interface ApproveDecision {
  test_id: number;
  decision: "approve" | "reject";
}
