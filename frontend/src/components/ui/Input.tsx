import { forwardRef, useId } from "react";
import type {
  InputHTMLAttributes,
  LabelHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";

export const inputClasses =
  "h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg placeholder:text-faint transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:cursor-not-allowed disabled:opacity-60";

export function Label({
  className,
  children,
  ...props
}: LabelHTMLAttributes<HTMLLabelElement> & { children: ReactNode }) {
  return (
    <label
      className={cn("text-2xs font-medium uppercase tracking-wide text-muted", className)}
      {...props}
    >
      {children}
    </label>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  hideLabel?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, hideLabel, className, id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <Label htmlFor={inputId} className={hideLabel ? "sr-only" : undefined}>
          {label}
        </Label>
      ) : null}
      <input
        ref={ref}
        id={inputId}
        aria-describedby={hintId}
        className={cn(inputClasses, className)}
        {...props}
      />
      {hint ? (
        <p id={hintId} className="text-2xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, className, id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      {label ? <Label htmlFor={inputId}>{label}</Label> : null}
      <textarea
        ref={ref}
        id={inputId}
        aria-describedby={hintId}
        className={cn(
          "min-h-20 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg placeholder:text-faint transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25",
          className,
        )}
        {...props}
      />
      {hint ? (
        <p id={hintId} className="text-2xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export function Checkbox({
  label,
  description,
  className,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; description?: ReactNode }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <div className={cn("flex items-start gap-2.5", className)}>
      <input
        id={inputId}
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-line-strong bg-surface accent-[rgb(var(--accent))] focus:ring-2 focus:ring-accent/30"
        {...props}
      />
      <label htmlFor={inputId} className="cursor-pointer text-sm text-fg">
        <span className="font-medium">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-xs font-normal leading-5 text-muted">
            {description}
          </span>
        ) : null}
      </label>
    </div>
  );
}
