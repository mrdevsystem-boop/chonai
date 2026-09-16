"use client";
import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, useId } from "react";

/**
 * Design conformance pass (LOCAL_UX_DESIGN_CONFORMANCE_REPORT.md findings
 * #9-11) — same fix as the Web copy of this file: added `variant` support
 * and hover/focus/disabled states via global classes in `globals.css`
 * (`.chonai-btn*`/`.chonai-input*`). Default variant ("primary") renders
 * byte-identical to the prior hardcoded style.
 */

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";

export function Button({
  children,
  variant = "primary",
  className,
  style,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode; variant?: ButtonVariant }) {
  // Final Design Audit: `style` was previously bundled into `...rest` and
  // then silently overwritten by this component's own literal `style={{}}`
  // below (JSX/spread semantics: a later `style` attribute on the same
  // element replaces, never merges with, an earlier one) — live-confirmed
  // on apps/admin/app/forgot-password/page.tsx's own `style={{marginTop:
  // ...}}` call: computed marginTop was 0px, not 16px (same bug, mirrored
  // from the Web copy of this file). Destructuring `style` out and
  // spreading it last restores every existing call site's intended
  // override without changing any call site's code or any default
  // (unstyled) Button's rendering.
  return (
    <button
      {...rest}
      className={["chonai-btn", `chonai-btn--${variant}`, className].filter(Boolean).join(" ")}
      style={{
        border: "none",
        borderRadius: "var(--radius-md)",
        padding: "var(--spacing-12) var(--spacing-20)",
        fontSize: "var(--font-size-button)",
        lineHeight: "var(--line-height-button)",
        fontWeight: "var(--font-weight-button)",
        cursor: "pointer",
        minHeight: "var(--touch-target-min)",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function Input({
  label,
  helperText,
  errorText,
  className,
  id,
  style,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; helperText?: string; errorText?: string }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const helperId = helperText ? `${inputId}-helper` : undefined;
  const errorId = errorText ? `${inputId}-error` : undefined;
  const input = (
    <input
      {...rest}
      id={inputId}
      aria-describedby={[helperId, errorId].filter(Boolean).join(" ") || undefined}
      aria-invalid={errorText ? true : undefined}
      className={["chonai-input", errorText && "chonai-input--error", className].filter(Boolean).join(" ")}
      style={{
        border: "1px solid var(--color-border-default)",
        borderRadius: "var(--radius-md)",
        padding: "var(--spacing-12)",
        fontSize: "var(--font-size-body)",
        lineHeight: "var(--line-height-body)",
        width: "100%",
        minHeight: "var(--touch-target-min)",
        ...style,
      }}
    />
  );
  if (!label && !helperText && !errorText) return input;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
      {label && (
        <label htmlFor={inputId} style={{ fontSize: "var(--font-size-caption)", fontWeight: 600, color: "var(--color-text-secondary)" }}>
          {label}
        </label>
      )}
      {input}
      {errorText && (
        <span id={errorId} role="alert" style={{ fontSize: "var(--font-size-caption)", color: "var(--color-status-error)" }}>
          {errorText}
        </span>
      )}
      {!errorText && helperText && (
        <span id={helperId} style={{ fontSize: "var(--font-size-caption)", color: "var(--color-text-tertiary)" }}>
          {helperText}
        </span>
      )}
    </div>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        background: "var(--color-background-surface)",
        border: "1px solid var(--color-border-default)",
        borderRadius: "var(--radius-lg)",
        padding: "var(--spacing-16)",
      }}
    >
      {children}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div style={{ padding: "var(--spacing-32)", textAlign: "center", color: "var(--color-text-secondary)" }}>
      {message}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div style={{ padding: "var(--spacing-24)", textAlign: "center", color: "var(--color-status-error)" }}>
      <p>{message}</p>
      {onRetry && <Button onClick={onRetry}>Thử lại</Button>}
    </div>
  );
}

export function Skeleton({ height = 20 }: { height?: number }) {
  return (
    <div style={{ height, background: "var(--color-border-default)", borderRadius: "var(--radius-sm)", opacity: 0.6 }} />
  );
}
