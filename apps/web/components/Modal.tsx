"use client";
import { ReactNode, useEffect } from "react";

/** Props per COMPONENT_SPEC.md: title, onClose, size. role=dialog, aria-modal=true, labelled by title. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.4)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 100,
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--color-background-surface)",
          borderRadius: "var(--radius-lg)",
          padding: "var(--spacing-24)",
          width: 420,
          maxWidth: "90vw",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--spacing-16)" }}>
          <h2 id="modal-title" style={{ fontSize: 18, margin: 0 }}>
            {title}
          </h2>
          <button onClick={onClose} aria-label="Đóng" style={{ background: "none", border: "none", fontSize: 18, cursor: "pointer" }}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
