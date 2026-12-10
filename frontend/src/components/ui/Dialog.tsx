import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Track stacked dialogs so Escape closes only the topmost and scroll lock is
// restored only when the last dialog closes.
const dialogStack: string[] = [];

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  side?: "center" | "right";
  widthClass?: string;
  icon?: ReactNode;
}

/**
 * Hand-rolled accessible dialog/drawer: focus trap, Escape to close, backdrop
 * click, focus restoration, aria-modal + labelled title. No library.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  side = "center",
  widthClass,
  icon,
}: DialogProps) {
  const titleId = useId();
  const descId = useId();
  const dialogId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement as HTMLElement | null;
    dialogStack.push(dialogId);
    const { body } = document;
    const wasLocked = body.style.overflow === "hidden";
    body.style.overflow = "hidden";

    const panel = panelRef.current;
    const focusFirst = () => {
      if (!panel) return;
      const first = panel.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? panel).focus();
    };
    const timer = window.setTimeout(focusFirst, 0);

    function onKeyDown(event: KeyboardEvent) {
      if (dialogStack[dialogStack.length - 1] !== dialogId) return;
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (focusables.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown, true);
      const index = dialogStack.lastIndexOf(dialogId);
      if (index !== -1) dialogStack.splice(index, 1);
      if (dialogStack.length === 0 && !wasLocked) body.style.overflow = "";
      previouslyFocused.current?.focus?.();
    };
    // onClose is read through a ref so polling re-renders cannot tear down the
    // dialog's focus trap and scroll lock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dialogId]);

  if (!open) return null;

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-50 flex bg-black/40 backdrop-blur-[1px]",
        side === "right" ? "items-stretch justify-end" : "items-start justify-center overflow-y-auto p-4 sm:p-8",
      )}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          "animate-scale-in border border-line bg-surface shadow-pop outline-none",
          side === "right"
            ? "flex h-full w-full max-w-xl flex-col rounded-l-xl"
            : `my-auto flex max-h-[calc(100vh-4rem)] w-full flex-col rounded-xl ${widthClass ?? "max-w-lg"}`,
        )}
      >
        <div className="flex items-start gap-3 border-b border-line px-5 py-4">
          {icon ? <div className="mt-0.5 text-accent">{icon}</div> : null}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-sm font-semibold text-fg">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="mt-1 text-xs text-muted text-pretty">
                {description}
              </p>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close dialog"
            className="-mr-1.5 -mt-1"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2/40 px-5 py-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
