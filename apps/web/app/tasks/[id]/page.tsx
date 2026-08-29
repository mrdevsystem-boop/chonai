"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { Button, ErrorState, Input, Skeleton } from "../../../components/ui";
import { MemberPicker, PickableMember } from "../../../components/MemberPicker";
import { PriorityPicker, TaskPriorityValue } from "../../../components/PriorityPicker";
import { NavShell } from "../../../components/NavShell";

interface TaskDetailData {
  id: string;
  familyId: string;
  title: string;
  description: string | null;
  assigneeId: string | null;
  priority: TaskPriorityValue;
  status: "TODO" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  dueAt: string | null;
}

/**
 * Screen: taskDetail — GET /tasks/:id, POST start|complete|cancel, PATCH
 * /tasks/:id, DELETE /tasks/:id.
 * Lifecycle (C8): TODO -> IN_PROGRESS -> COMPLETED; TODO/IN_PROGRESS ->
 * CANCELLED requires explicit confirmation. COMPLETED/CANCELLED are
 * terminal — no lifecycle actions render for them, but Edit/Delete are
 * still available per canonical actions_vi (`Sửa`, `Xoá (xác nhận)`) —
 * "Tasks Edit/Delete" fix (LOCAL_UX_AUTH_DATA_COMPLETION_REPORT.md,
 * Round 3): both endpoints already existed in the approved API
 * (apps/api/src/tasks/tasks.controller.ts) and were simply never wired
 * from this screen.
 */
export default function TaskDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [task, setTask] = useState<TaskDetailData | null>(null);
  const [members, setMembers] = useState<PickableMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  // Edit-form local state
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [priority, setPriority] = useState<TaskPriorityValue>("NORMAL");
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);

  function load() {
    setError(null);
    apiFetch<TaskDetailData>(`/tasks/${params.id}`)
      .then((t) => {
        setTask(t);
        setTitle(t.title);
        setDueAt(t.dueAt ? t.dueAt.slice(0, 10) : "");
        setPriority(t.priority);
        setAssigneeIds(t.assigneeId ? [t.assigneeId] : []);
        return apiFetch<PickableMember[]>(`/families/${t.familyId}/members`);
      })
      .then(setMembers)
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load"));
  }

  useEffect(load, [params.id]);

  async function transition(action: "start" | "complete" | "cancel") {
    setBusy(true);
    try {
      const updated = await apiFetch<TaskDetailData>(`/tasks/${params.id}/${action}`, { method: "POST" });
      setTask(updated);
      setConfirmingCancel(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function onSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const updated = await apiFetch<TaskDetailData>(`/tasks/${params.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title,
          priority,
          assigneeId: assigneeIds[0] ?? null,
          dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        }),
      });
      setTask(updated);
      setEditing(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/tasks/${params.id}`, { method: "DELETE" });
      router.push("/tasks");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        {!task && !error && <Skeleton />}
        {error && <ErrorState message={error} onRetry={load} />}
        {task && !editing && (
          <>
            <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>{task.title}</h1>
            <p style={{ color: "var(--color-text-secondary)" }}>Trạng thái: {task.status}</p>
            <p style={{ color: "var(--color-text-secondary)" }}>
              Người nhận: {members.find((m) => m.userId === task.assigneeId)?.displayName ?? "Chưa gán"}
            </p>
            <p style={{ color: "var(--color-text-secondary)" }}>
              Hạn: {task.dueAt ? new Date(task.dueAt).toLocaleDateString() : "Không có"}
            </p>
            <p style={{ color: "var(--color-text-secondary)" }}>Ưu tiên: {task.priority}</p>

            <div style={{ display: "flex", gap: "var(--spacing-12)", flexWrap: "wrap" }}>
              {task.status === "TODO" && (
                <Button disabled={busy} onClick={() => transition("start")}>Bắt đầu</Button>
              )}
              {(task.status === "TODO" || task.status === "IN_PROGRESS") && (
                <Button disabled={busy} onClick={() => transition("complete")}>Hoàn thành</Button>
              )}
              {(task.status === "TODO" || task.status === "IN_PROGRESS") && (
                <Button variant="ghost" disabled={busy} onClick={() => setConfirmingCancel(true)}>Hủy</Button>
              )}
              <Button variant="secondary" disabled={busy} onClick={() => setEditing(true)}>Sửa</Button>
              <Button variant="destructive" disabled={busy} onClick={() => setConfirmingDelete(true)}>Xoá</Button>
            </div>

            {confirmingCancel && (
              <div style={{ marginTop: "var(--spacing-16)", padding: "var(--spacing-16)", border: "1px solid var(--color-status-error)", borderRadius: "var(--radius-md)" }}>
                <p>Bạn có chắc muốn hủy nhiệm vụ này?</p>
                <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
                  <Button variant="destructive" disabled={busy} onClick={() => transition("cancel")}>Xác nhận hủy</Button>
                  <Button variant="ghost" disabled={busy} onClick={() => setConfirmingCancel(false)}>Không</Button>
                </div>
              </div>
            )}

            {confirmingDelete && (
              <div style={{ marginTop: "var(--spacing-16)", padding: "var(--spacing-16)", border: "1px solid var(--color-status-error)", borderRadius: "var(--radius-md)" }}>
                <p>Xoá nhiệm vụ này? Không thể hoàn tác.</p>
                <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
                  <Button variant="destructive" disabled={busy} onClick={onDelete}>{busy ? "Đang xoá..." : "Xác nhận xoá"}</Button>
                  <Button variant="ghost" disabled={busy} onClick={() => setConfirmingDelete(false)}>Huỷ</Button>
                </div>
              </div>
            )}
          </>
        )}

        {task && editing && (
          <form onSubmit={onSaveEdit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
            <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Sửa nhiệm vụ</h1>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            <Input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            <PriorityPicker value={priority} onChange={setPriority} />
            <MemberPicker members={members} selected={assigneeIds} onChange={setAssigneeIds} multiple={false} />
            {error && <span style={{ color: "var(--color-status-error)" }}>{error}</span>}
            <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
              <Button type="submit" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>Huỷ</Button>
            </div>
          </form>
        )}
      </div>
    </NavShell>
  );
}
