"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { TaskRowData } from "../../../components/TaskRow";
import { Button, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

/**
 * Screen: taskDetail — GET /tasks/:id, POST start|complete|cancel.
 * Lifecycle (C8): TODO -> IN_PROGRESS -> COMPLETED; TODO/IN_PROGRESS ->
 * CANCELLED requires explicit confirmation (the confirm dialog below).
 * COMPLETED/CANCELLED are terminal — no actions render for them.
 */
export default function TaskDetailPage() {
  const params = useParams<{ id: string }>();
  const [task, setTask] = useState<TaskRowData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [busy, setBusy] = useState(false);

  function load() {
    setError(null);
    apiFetch<TaskRowData>(`/tasks/${params.id}`)
      .then(setTask)
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load"));
  }

  useEffect(load, [params.id]);

  async function transition(action: "start" | "complete" | "cancel") {
    setBusy(true);
    try {
      const updated = await apiFetch<TaskRowData>(`/tasks/${params.id}/${action}`, { method: "POST" });
      setTask(updated);
      setConfirmingCancel(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        {!task && !error && <Skeleton />}
        {error && <ErrorState message={error} onRetry={load} />}
        {task && (
          <>
            <h1 style={{ fontSize: 20 }}>{task.title}</h1>
            <p style={{ color: "var(--color-text-secondary)" }}>Trạng thái: {task.status}</p>

            {task.status === "TODO" && (
              <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
                <Button disabled={busy} onClick={() => transition("start")}>Bắt đầu</Button>
                <Button disabled={busy} onClick={() => transition("complete")}>Hoàn thành</Button>
                <Button disabled={busy} onClick={() => setConfirmingCancel(true)}>Hủy</Button>
              </div>
            )}
            {task.status === "IN_PROGRESS" && (
              <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
                <Button disabled={busy} onClick={() => transition("complete")}>Hoàn thành</Button>
                <Button disabled={busy} onClick={() => setConfirmingCancel(true)}>Hủy</Button>
              </div>
            )}

            {confirmingCancel && (
              <div style={{ marginTop: "var(--spacing-16)", padding: "var(--spacing-16)", border: "1px solid var(--color-status-error)", borderRadius: "var(--radius-md)" }}>
                <p>Bạn có chắc muốn hủy nhiệm vụ này?</p>
                <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
                  <Button disabled={busy} onClick={() => transition("cancel")}>Xác nhận hủy</Button>
                  <Button disabled={busy} onClick={() => setConfirmingCancel(false)}>Không</Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </NavShell>
  );
}
