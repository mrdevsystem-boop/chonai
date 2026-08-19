"use client";
import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

/** Component names match Component Library.dc.html 1:1 — never renamed (§17). */

export function Button({ children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return (
    <button
      {...rest}
      style={{
        background: "var(--color-action-primary)",
        color: "var(--color-text-inverse)",
        border: "none",
        borderRadius: "var(--radius-md)",
        padding: "var(--spacing-12) var(--spacing-20)",
        fontSize: 14,
        fontWeight: 600,
        cursor: "pointer",
        minHeight: "var(--touch-target-min)",
      }}
    >
      {children}
    </button>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      style={{
        border: "1px solid var(--color-border-default)",
        borderRadius: "var(--radius-md)",
        padding: "var(--spacing-12)",
        fontSize: 14,
        width: "100%",
        minHeight: "var(--touch-target-min)",
      }}
    />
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
      {onRetry && <Button onClick={onRetry}>Retry</Button>}
    </div>
  );
}

/** COMPONENT_SPEC.md: icon-only tap target, always labelled for assistive tech. 44x44px hit area. */
export function IconButton({
  icon,
  label,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: ReactNode; label: string }) {
  return (
    <button
      {...rest}
      aria-label={label}
      style={{
        width: 44,
        height: 44,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--color-action-primary)",
        color: "var(--color-text-inverse)",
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
