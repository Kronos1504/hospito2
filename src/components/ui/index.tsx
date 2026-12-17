import * as React from "react";
import { cn } from "@/lib/utils";

/* Button — pill geometry from the reference, four intents, no surprises. */
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "accent";
type ButtonSize = "sm" | "md" | "lg";

const variantClass: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--color-charcoal)] text-white hover:bg-[#1B212A] disabled:bg-[var(--color-text-disabled)] disabled:text-white",
  secondary:
    "bg-[var(--color-card-primary)] text-[var(--color-plum)] border border-[var(--color-hairline)] hover:bg-[var(--color-card-secondary)]",
  ghost:
    "bg-transparent text-[var(--color-plum)] hover:bg-[var(--color-card-secondary)]",
  danger:
    "bg-[var(--color-critical)] text-white hover:brightness-95",
  accent:
    "bg-[var(--color-lavender)] text-[var(--color-plum)] hover:bg-[var(--color-lavender-soft)]",
};

const sizeClass: Record<ButtonSize, string> = {
  sm: "h-9 px-4 text-[13px]",
  md: "h-11 px-5 text-[14px]",
  lg: "h-13 px-7 text-[15px]",
};

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", loading, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-70",
        variantClass[variant],
        sizeClass[size],
        className,
      )}
      {...props}
    >
      {loading && (
        <span
          aria-hidden
          className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
    </button>
  ),
);
Button.displayName = "Button";

/* Card */
export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-card)] border border-[var(--color-hairline)] bg-[var(--color-card-primary)] shadow-[var(--shadow-card)]",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 px-5 pt-5 pb-3", className)}>
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--color-plum)]">{title}</h3>
        {subtitle ? (
          <p className="mt-0.5 text-[12.5px] leading-snug text-[var(--color-text-secondary)]">{subtitle}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

/* Badge — text + colour, never colour alone. */
export function Badge({
  children,
  fg,
  bg,
  className,
  dot = false,
}: {
  children: React.ReactNode;
  fg?: string;
  bg?: string;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold leading-none whitespace-nowrap",
        className,
      )}
      style={{ color: fg ?? "var(--color-plum)", background: bg ?? "var(--color-tile)" }}
    >
      {dot && (
        <span aria-hidden className="size-1.5 rounded-full" style={{ background: fg ?? "currentColor" }} />
      )}
      {children}
    </span>
  );
}

/* Status pill for readiness / provenance / ambulance states. */
export function StatusPill({
  label,
  fg,
  bg,
  className,
}: {
  label: string;
  fg: string;
  bg: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold leading-none",
        className,
      )}
      style={{ color: fg, background: bg }}
    >
      <span aria-hidden className="size-1.5 rounded-full" style={{ background: fg }} />
      {label}
    </span>
  );
}

/* Field primitives */
export function Label({ children, htmlFor, hint }: { children: React.ReactNode; htmlFor?: string; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline justify-between gap-2">
      <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--color-plum-600)]">
        {children}
      </span>
      {hint ? <span className="text-[11px] text-[var(--color-plum-400)]">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "w-full rounded-[var(--radius-field)] border border-[var(--color-hairline)] bg-[var(--color-card-secondary)] px-3.5 py-2.5 text-[14px] text-[var(--color-plum)] placeholder:text-[var(--color-plum-400)] focus:border-[var(--color-plum)] focus:outline-none disabled:bg-[var(--color-tile)]";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => <input ref={ref} className={cn(inputClass, className)} {...props} />,
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref} className={cn(inputClass, "min-h-[88px] resize-y", className)} {...props} />
  ),
);
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select ref={ref} className={cn(inputClass, "appearance-none pr-9", className)} {...props}>
      {children}
    </select>
  ),
);
Select.displayName = "Select";

/* Empty / loading / error states — every list has all three. */
export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      {icon ? <div className="text-[var(--color-plum-400)]">{icon}</div> : null}
      <p className="text-[15px] font-semibold text-[var(--color-plum)]">{title}</p>
      {description ? (
        <p className="max-w-sm text-[13px] leading-relaxed text-[var(--color-plum-600)]">{description}</p>
      ) : null}
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn("animate-pulse rounded-xl bg-[var(--color-card-secondary)]", className)}
      aria-hidden
    />
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <p className="text-[14px] font-semibold text-[var(--color-unavailable)]">Something went wrong</p>
      <p className="max-w-md text-[13px] text-[var(--color-plum-600)]">{message}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

/* Section heading used across pages */
export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow ? (
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-plum)]">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="text-h2 text-[var(--color-plum)]">{title}</h2>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[var(--color-plum-600)]">
            {description}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
