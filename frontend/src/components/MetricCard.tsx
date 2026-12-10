import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { formatCount, formatDuration, formatRate } from "@/lib/format";
import { InfoHint, Dash } from "./ui/Tooltip";

export type MetricFormat = "rate" | "count" | "duration" | "raw";

interface MetricCardProps {
  label: string;
  value: number | string | null | undefined;
  format?: MetricFormat;
  hint?: ReactNode;
  footer?: ReactNode;
  icon?: ReactNode;
  nullReason?: string;
  tone?: "default" | "danger" | "success" | "warning";
  className?: string;
}

const tones = {
  default: "text-fg",
  danger: "text-danger",
  success: "text-success",
  warning: "text-warning",
};

function formatValue(value: number | string, format: MetricFormat): string {
  if (typeof value === "string") return value;
  switch (format) {
    case "rate":
      return formatRate(value);
    case "duration":
      return formatDuration(value);
    case "count":
      return formatCount(value);
    default:
      return String(value);
  }
}

export function MetricCard({
  label,
  value,
  format = "count",
  hint,
  footer,
  icon,
  nullReason = "The API did not return a value for this metric.",
  tone = "default",
  className,
}: MetricCardProps) {
  const isNull = value === null || value === undefined;
  return (
    <div
      className={cn(
        "group flex min-w-0 flex-col justify-between rounded-xl border border-line bg-surface p-4 shadow-panel transition-colors hover:border-line-strong",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-2xs font-medium uppercase tracking-wide text-muted">
            {label}
          </span>
          {hint ? <InfoHint>{hint}</InfoHint> : null}
        </div>
        {icon ? <span className="text-faint">{icon}</span> : null}
      </div>
      <div className={cn("mt-2 text-2xl font-semibold leading-8 tabular", tones[tone])}>
        {isNull ? (
          <Dash reason={nullReason} />
        ) : (
          formatValue(value, format)
        )}
      </div>
      <div className="mt-1.5 min-h-4 text-2xs leading-4 text-muted">
        {footer ?? null}
      </div>
    </div>
  );
}
