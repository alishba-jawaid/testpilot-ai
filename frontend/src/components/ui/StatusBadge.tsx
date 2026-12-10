import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { EM_DASH, formatValue } from "@/lib/format";

type Variant = "neutral" | "success" | "warning" | "danger" | "info" | "accent";

const styles: Record<Variant, string> = {
  neutral: "bg-surface-2 text-muted border-line",
  success: "bg-success-soft text-success border-success/25",
  warning: "bg-warning-soft text-warning border-warning/25",
  danger: "bg-danger-soft text-danger border-danger/25",
  info: "bg-info-soft text-info border-info/25",
  accent: "bg-accent-soft text-accent border-accent/25",
};

const dots: Record<Variant, string> = {
  neutral: "bg-faint",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
  accent: "bg-accent",
};

const STATUS_VARIANTS: Record<string, Variant> = {
  passed: "success",
  passed_after_retry: "success",
  completed: "success",
  approved: "success",
  confirmed: "success",
  ready: "success",
  active: "success",
  success: "success",
  healthy: "success",
  passed_first_attempt: "success",

  failed: "danger",
  error: "danger",
  rejected: "danger",
  not_ready: "danger",
  critical: "danger",
  cancelled: "neutral",
  canceled: "neutral",

  blocked: "warning",
  awaiting_approval: "warning",
  at_risk: "warning",
  paused: "warning",
  warning: "warning",
  medium: "warning",
  high: "warning",
  pending: "warning",
  needs_review: "warning",

  running: "info",
  queued: "info",
  in_progress: "info",
  scheduled: "info",
  info: "info",

  skipped: "neutral",
  not_run: "neutral",
  draft: "neutral",
  duplicate: "neutral",
  archived: "neutral",
  inactive: "neutral",
  low: "neutral",
  unknown: "neutral",
  open: "accent",
};

const LABELS: Record<string, string> = {
  passed_after_retry: "Passed after retry",
  awaiting_approval: "Awaiting approval",
  not_run: "Not run",
  not_ready: "Not ready",
  at_risk: "At risk",
  in_progress: "In progress",
  needs_review: "Needs review",
};

export function statusVariant(status: string | null | undefined): Variant {
  if (!status) return "neutral";
  return STATUS_VARIANTS[status.toLowerCase()] ?? "neutral";
}

/** Renders status pills for tests, runs, defects, workflows and readiness. */
export function StatusBadge({
  status,
  className,
  dot = true,
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  status: string | null | undefined;
  dot?: boolean;
}) {
  const variant = statusVariant(status);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-2xs font-medium leading-4",
        styles[variant],
        className,
      )}
      {...props}
    >
      {dot ? (
        <span className={cn("h-1.5 w-1.5 rounded-full", dots[variant])} aria-hidden="true" />
      ) : null}
      {status ? (LABELS[status.toLowerCase()] ?? formatValue(status)) : EM_DASH}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: string | null | undefined }) {
  return <StatusBadge status={severity} />;
}

export function RiskBadge({ risk }: { risk: string | null | undefined }) {
  return <StatusBadge status={risk} dot={false} />;
}
