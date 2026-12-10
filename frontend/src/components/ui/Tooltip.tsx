import { useId } from "react";
import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { EM_DASH } from "@/lib/format";

export function Tooltip({
  content,
  children,
  className,
  side = "top",
}: {
  content: ReactNode;
  children: ReactNode;
  className?: string;
  side?: "top" | "bottom";
}) {
  const id = useId();
  return (
    <span
      className={cn("group/tt relative inline-flex", className)}
      aria-describedby={id}
    >
      {children}
      <span
        role="tooltip"
        id={id}
        className={cn(
          "pointer-events-none invisible absolute left-1/2 z-[60] w-max max-w-[16rem] -translate-x-1/2 rounded-md border border-line-strong bg-surface px-2 py-1.5 text-2xs font-normal leading-4 text-fg opacity-0 shadow-pop transition-opacity duration-100",
          "group-hover/tt:visible group-hover/tt:opacity-100 group-focus-within/tt:visible group-focus-within/tt:opacity-100",
          side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
        )}
      >
        {content}
      </span>
    </span>
  );
}

/** A metric hint: small info icon with an accessible tooltip. */
export function InfoHint({ children }: { children: ReactNode }) {
  return (
    <Tooltip content={children}>
      <button
        type="button"
        aria-label="More information"
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-faint transition-colors hover:text-muted"
      >
        <Info className="h-3 w-3" aria-hidden="true" />
      </button>
    </Tooltip>
  );
}

/**
 * An em dash for undefined data, with an explanation on hover/focus.
 * Use whenever a value is null rather than rendering 0 or "undefined".
 */
export function Dash({ reason = "Not available yet" }: { reason?: string }) {
  return (
    <Tooltip content={reason}>
      <span
        tabIndex={0}
        aria-label={`Not available: ${reason}`}
        className="cursor-help rounded text-faint underline decoration-faint/40 decoration-dotted underline-offset-4"
      >
        {EM_DASH}
      </span>
    </Tooltip>
  );
}
