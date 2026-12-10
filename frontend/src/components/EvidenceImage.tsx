import { useEffect, useState } from "react";
import { ImageOff, Maximize2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { evidenceUrl } from "@/lib/api";

export function EvidenceImage({
  path,
  alt,
  className,
  imgClassName,
  onOpen,
}: {
  path: string | null | undefined;
  alt: string;
  className?: string;
  imgClassName?: string;
  onOpen?: () => void;
}) {
  const src = evidenceUrl(path);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong bg-surface-2/50 p-4 text-center",
          className,
        )}
      >
        <ImageOff className="h-4 w-4 text-faint" aria-hidden="true" />
        <span className="text-2xs text-muted">Screenshot unavailable</span>
      </div>
    );
  }

  const image = (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn("h-full w-full object-cover", imgClassName)}
    />
  );

  if (!onOpen) {
    return <div className={cn("overflow-hidden rounded-lg border border-line bg-surface-2", className)}>{image}</div>;
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open ${alt} at full size`}
      className={cn(
        "group relative block overflow-hidden rounded-lg border border-line bg-surface-2 text-left",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        className,
      )}
    >
      {image}
      <span className="pointer-events-none absolute inset-0 flex items-end justify-end bg-gradient-to-t from-black/40 via-transparent to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        <span className="rounded-md bg-black/60 p-1.5 text-white">
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </span>
    </button>
  );
}
