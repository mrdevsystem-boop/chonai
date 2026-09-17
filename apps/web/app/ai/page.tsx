"use client";
import { useEffect, useRef, useState } from "react";
import { apiFetch, ApiClientError } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { AIMessage, AIMessageData } from "../../components/AIMessage";
import { AISuggestion } from "../../components/AISuggestion";
import { AIActionCard, AIActionCardData } from "../../components/AIActionCard";
import { ProductCard } from "../../components/ProductCard";
import { Input, IconButton, ErrorState, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";
import { isSafeHttpUrl } from "../../lib/url";

/**
 * Feature: ai-product-search (ARCHITECTURE.md Decision 1). Shape mirrors
 * `PublicDiscoveredProduct` in
 * `apps/api/src/product-discovery/product-discovery.service.ts` exactly —
 * same shape Home's `ProductCard` grid already renders.
 */
interface AiSearchedProduct {
  externalId: string;
  name: string;
  imageUrl: string;
  price: string;
  currency: string;
  affiliateUrl: string;
}

/** Screen: ai (route /ai) — POST /ai/conversations/:id/messages, POST /ai/actions/:id/confirm|cancel, GET /ai/suggestions. Family-scoped. */
export default function AiPage() {
  const { family } = useCurrentFamily();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessageData[]>([]);
  const [suggestions, setSuggestions] = useState<{ text: string }[]>([]);
  const [pendingAction, setPendingAction] = useState<AIActionCardData | null>(null);
  /**
   * Feature: ai-product-search (ARCHITECTURE.md Decision 1 "What this
   * explicitly does NOT do"): `search_products` results are not persisted
   * anywhere beyond the assistant's plain-text message — reloading this
   * conversation (the `GET /ai/conversations/:id` effect above) will show
   * the text but not re-render past turns' product cards. This state only
   * ever grows from a live `send()` response in the current session, keyed
   * by the assistant message id it belongs to.
   */
  const [productsByMessageId, setProductsByMessageId] = useState<Record<string, AiSearchedProduct[]>>({});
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
        setError(err instanceof ApiClientError ? err.message : "Không tải được dữ liệu");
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
      const res = await apiFetch<{ messages: AIMessageData[]; action: AIActionCardData | null; products?: AiSearchedProduct[] }>(
        `/ai/conversations/${conversationId}/messages`,
        { method: "POST", body: JSON.stringify({ content: text }) }
      );
      setMessages((prev) => [...prev, ...res.messages]);
      setPendingAction(res.action);
      /**
       * `products` (even `products: []`) is present only when this reply
       * came from the `search_products` tool (ARCHITECTURE.md Decision 1).
       * Empty is a valid response — the assistant's own text already says
       * "chưa tìm thấy..." in that case (`handleToolCall`'s branch), so
       * there's nothing extra to render, just don't crash. Attach to the
       * last assistant message in this turn's response (the one the reply
       * text belongs to).
       */
      if (res.products !== undefined) {
        const assistantMessage = [...res.messages].reverse().find((m) => m.role === "assistant");
        if (assistantMessage) {
          setProductsByMessageId((prev) => ({ ...prev, [assistantMessage.id]: res.products! }));
        }
      }
      setInput("");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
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
      setError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
    }
  }

  async function cancelAction() {
    if (!pendingAction) return;
    try {
      const updated = await apiFetch<AIActionCardData>(`/ai/actions/${pendingAction.id}/cancel`, { method: "POST" });
      setPendingAction(updated);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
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
            <div key={m.id}>
              <AIMessage role={m.role} text={m.content} timestamp={m.createdAt} />
              {/*
                Feature: ai-product-search (ARCHITECTURE.md Decision 1) —
                `search_products` tool results rendered directly beneath the
                assistant message bubble they belong to, same sibling-branch
                pattern as `AIActionCard` below (present when an `action`
                accompanies a reply). "compact" variant per Component
                Library.dc.html — this IS its intended chat-context use case.
              */}
              {productsByMessageId[m.id] && productsByMessageId[m.id].length > 0 && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: "var(--spacing-8)",
                    marginBottom: "var(--spacing-12)",
                  }}
                >
                  {productsByMessageId[m.id]
                    .filter((p) => isSafeHttpUrl(p.affiliateUrl))
                    .map((p) => (
                      <ProductCard
                        key={p.externalId}
                        variant="compact"
                        image={p.imageUrl}
                        name={p.name}
                        price={new Intl.NumberFormat("vi-VN", { style: "currency", currency: p.currency }).format(Number(p.price))}
                        href={p.affiliateUrl}
                      />
                    ))}
                </div>
              )}
            </div>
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
