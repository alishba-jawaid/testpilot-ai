export const EM_DASH = "—";

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function trimZeros(value: string): string {
  return value.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
}

function round(value: number, digits: number): string {
  const factor = 10 ** digits;
  return trimZeros((Math.round(value * factor) / factor).toFixed(digits));
}

/**
 * Formats a rate expressed as a ratio (0–1) for display.
 * Values greater than 1 are treated as already being percentages, a defensive
 * choice so a backend change can never render "8700%".
 * Null/undefined/NaN means the denominator is undefined: render an em dash.
 */
export function formatRate(value: number | null | undefined, digits = 1): string {
  if (!isFiniteNumber(value)) return EM_DASH;
  const percent = value > 1 ? value : value * 100;
  return `${round(percent, digits)}%`;
}

/** Formats a value already expressed in percent (0–100). */
export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (!isFiniteNumber(value)) return EM_DASH;
  return `${round(value, digits)}%`;
}

/** Formats counts/metrics with tabular-friendly grouping. Never prints NaN. */
export function formatCount(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return EM_DASH;
  return new Intl.NumberFormat().format(value);
}

export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (!isFiniteNumber(value)) return EM_DASH;
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(value);
}

/** "0.9s", "1.2s", "45ms", "2m 05s". Undefined durations render "—". */
export function formatDuration(ms: number | null | undefined): string {
  if (!isFiniteNumber(ms) || ms < 0) return EM_DASH;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) {
    const seconds = ms / 1000;
    return `${seconds >= 10 ? Math.round(seconds) : round(seconds, 1)}s`;
  }
  if (ms < 3_600_000) {
    const minutes = Math.floor(ms / 60_000);
    const seconds = Math.round((ms % 60_000) / 1000);
    return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  }
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.round((ms % 3_600_000) / 60_000);
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return EM_DASH;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return EM_DASH;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatDateShort(value: string | null | undefined): string {
  if (!value) return EM_DASH;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return EM_DASH;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

export function formatTrendDate(value: string | null | undefined): string {
  if (!value) return EM_DASH;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(
    date,
  );
}

/** Turns "passed_after_retry" into "Passed after retry". */
export function humanize(value: string | null | undefined): string {
  if (!value) return EM_DASH;
  const spaced = value.replace(/[_-]+/g, " ").trim();
  if (!spaced) return EM_DASH;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Safe rendering for Record<string, unknown> values. Never prints undefined/NaN. */
export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return EM_DASH;
  if (typeof value === "string") return value.trim() ? value : EM_DASH;
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : EM_DASH;
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    if (value.length === 0) return EM_DASH;
    return value.map((item) => formatValue(item)).join(", ");
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return EM_DASH;
    }
  }
  return String(value);
}

export function percentWidth(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return "0%";
  const percent = value > 1 ? value : value * 100;
  return `${Math.min(100, Math.max(0, percent))}%`;
}

export function computeDuration(
  startedAt: string | null | undefined,
  finishedAt: string | null | undefined,
): number | null {
  if (!startedAt || !finishedAt) return null;
  const start = new Date(startedAt).getTime();
  const end = new Date(finishedAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return end - start;
}
