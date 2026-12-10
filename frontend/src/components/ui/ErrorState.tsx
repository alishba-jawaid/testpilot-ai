import { AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "./Button";
import { cn } from "@/lib/utils";

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  className,
  compact = false,
}: {
  title?: string;
  message?: string | null;
  onRetry?: () => void;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-danger/30 bg-danger-soft/40 px-6 text-center",
        compact ? "py-6" : "py-12",
        className,
      )}
    >
      <AlertTriangle className="h-5 w-5 text-danger" aria-hidden="true" />
      <h3 className="mt-2 text-sm font-semibold text-fg">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-5 text-muted text-pretty">
        {message || "The request could not be completed."}
      </p>
      {onRetry ? (
        <Button size="sm" variant="secondary" className="mt-4" onClick={onRetry}>
          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </Button>
      ) : null}
    </div>
  );
}

export function InlineError({ message }: { message?: string | null }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft/40 px-3 py-2 text-xs text-danger"
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message || "Request failed. Please try again."}</span>
    </div>
  );
}
