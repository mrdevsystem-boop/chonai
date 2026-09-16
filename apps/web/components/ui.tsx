"use client";
import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, useId } from "react";

/**
 * Component names match Component Library.dc.html 1:1 — never renamed (§17).
 *
 * Design conformance pass (LOCAL_UX_DESIGN_CONFORMANCE_REPORT.md findings
 * #9-11): `Button`/`Input` previously had zero hover/focus/active/disabled
 * styling (COMPONENT_SPEC.md requires "States: default, pressed, disabled,
 * loading" + "Focus-visible ring" for Button; "default, focused, filled,
 * error, disabled" for Input) and `Button` had no `variant` prop despite
 * COMPONENT_SPEC.md naming `primary, secondary, ghost, destructive`.
 * Interactive states need real CSS (`:hover`/`:focus-visible`/`:disabled`
 * can't be expressed via inline `style`) — added as global classes in
 * `globals.css` (`.chonai-btn*`/`.chonai-input*`), applied via
 * `className` here. Variant colors moved from inline `style` to those
 * same classes so hover/focus can still override them without `!important`.
 * Default variant ("primary") renders byte-identical to the prior
 * hardcoded style — every existing `<Button>` call site is unaffected.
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
  // on apps/web/app/auth/forgot-password/page.tsx's own `style={{marginTop:
  // ...}}` call: computed marginTop was 0px, not 16px. Destructuring
  // `style` out and spreading it last restores every existing call site's
  // intended override without changing any call site's code or any
  // default (unstyled) Button's rendering.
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

/** COMPONENT_SPEC.md: icon-only tap target, always labelled for assistive tech. 44x44px hit area. */
export function IconButton({
  icon,
  label,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: ReactNode; label: string }) {
  return (
    <button
      {...rest}
      aria-label={label}
      className={["chonai-btn", "chonai-btn--primary", className].filter(Boolean).join(" ")}
      style={{
        width: 44,
        height: 44,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        border: "none",
        borderRadius: "var(--radius-md)",
        cursor: "pointer",
      }}
    >
      {icon}
    </button>
  );
}

export function Skeleton({ height = 20 }: { height?: number }) {
  return (
    <div
      style={{
        height,
        background: "var(--color-border-default)",
        borderRadius: "var(--radius-sm)",
        opacity: 0.6,
      }}
    />
  );
}
