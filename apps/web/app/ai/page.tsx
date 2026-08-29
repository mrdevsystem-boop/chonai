"use client";
import { useEffect, useRef, useState } from "react";
import { apiFetch, ApiClientError } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { AIMessage, AIMessageData } from "../../components/AIMessage";
import { AISuggestion } from "../../components/AISuggestion";
import { AIActionCard, AIActionCardData } from "../../components/AIActionCard";
import { Input, IconButton, ErrorState, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/** Screen: ai (route /ai) — POST /ai/conversations/:id/messages, POST /ai/actions/:id/confirm|cancel, GET /ai/suggestions. Family-scoped. */
export default function AiPage() {
  const { family } = useCurrentFamily();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessageData[]>([]);
  const [suggestions, setSuggestions] = useState<{ text: string }[]>([]);
  const [pendingAction, setPendingAction] = useState<AIActionCardData | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!family) return;
    (async () => {
      try {
        const existing = await apiFetch<{ id: string }[]>(`/ai/conversations?familyId=${family.id}`);
        let convId: string;
        if (existing.length > 0) {
          convId = existing[0].id;
          const detail = await apiFetch<{ messages: AIMessageData[]; pendingAction: AIActionCardData | null }>(`/ai/conversations/${convId}`);
          setMessages(detail.messages);
          if (detail.pendingAction) setPendingAction(detail.pendingAction);
        } else {
          const created = await apiFetch<{ id: string }>("/ai/conversations", { method: "POST", body: JSON.stringify({ familyId: family.id }) });
          convId = created.id;
        }
        setConversationId(convId);
        const s = await apiFetch<{ text: string }[]>(`/ai/suggestions?familyId=${family.id}`);
        setSuggestions(s);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    })();
  }, [family]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pendingAction]);

  async function send(text: string) {
    if (!conversationId || !text.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await apiFetch<{ messages: AIMessageData[]; action: AIActionCardData | null }>(
        `/ai/conversations/${conversationId}/messages`,
        { method: "POST", body: JSON.stringify({ content: text }) }
      );
      setMessages((prev) => [...prev, ...res.messages]);
      setPendingAction(res.action);
      setInput("");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setSending(false);
    }
  }

  async function confirmAction() {
    if (!pendingAction) return;
    try {
      const updated = await apiFetch<AIActionCardData>(`/ai/actions/${pendingAction.id}/confirm`, { method: "POST" });
      setPendingAction(updated);
      pollAction(updated.id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    }
  }

  async function cancelAction() {
    if (!pendingAction) return;
    try {
      const updated = await apiFetch<AIActionCardData>(`/ai/actions/${pendingAction.id}/cancel`, { method: "POST" });
      setPendingAction(updated);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    }
  }

  function pollAction(id: string, attempt = 0) {
    if (attempt > 20) return;
    setTimeout(async () => {
      const updated = await apiFetch<AIActionCardData>(`/ai/actions/${id}`);
      setPendingAction(updated);
      if (updated.status === "CONFIRMED" || updated.status === "EXECUTING") pollAction(id, attempt + 1);
    }, 500);
  }

  return (
    <NavShell>
      <div style={{ display: "flex", flexDirection: "column", height: "100vh", maxWidth: 640, margin: "0 auto" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", padding: "var(--spacing-16)" }}>Trợ lý AI</h1>
        <div style={{ flex: 1, overflowY: "auto", padding: "0 var(--spacing-16)" }}>
          {loading && <Skeleton height={200} />}
          {error && <ErrorState message={error} />}
          {!loading && messages.length === 0 && suggestions.length > 0 && (
            <div style={{ display: "flex", gap: "var(--spacing-8)", flexWrap: "wrap", marginBottom: "var(--spacing-16)" }}>
              {suggestions.map((s, i) => (
                <AISuggestion key={i} text={s.text} onPress={() => send(s.text)} />
              ))}
            </div>
          )}
          {messages.map((m) => (
            <AIMessage key={m.id} role={m.role} text={m.content} timestamp={m.createdAt} />
          ))}
          {pendingAction && <AIActionCard action={pendingAction} onConfirm={confirmAction} onCancel={cancelAction} />}
          <div ref={bottomRef} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          style={{ display: "flex", gap: "var(--spacing-8)", padding: "var(--spacing-16)", borderTop: "1px solid var(--color-border-default)" }}
        >
          <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Nhắn cho trợ lý..." disabled={sending || !conversationId} />
          <IconButton icon="➤" label="Gửi" type="submit" disabled={sending || !conversationId} />
        </form>
      </div>
    </NavShell>
  );
}
