"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, ApiClientError } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { isSafeHttpUrl } from "../../lib/url";
import { TaskRow, TaskRowData } from "../../components/TaskRow";
import { EventRow, EventRowData } from "../../components/EventRow";
import { AISuggestion } from "../../components/AISuggestion";
import { ProductCard } from "../../components/ProductCard";
import { Button, EmptyState, ErrorState, Skeleton, Card } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/**
 * Screen: home (Slice 05) — extends the Slice 01 family-daily-overview
 * reads (GET /tasks?due=today, GET /notifications?unread=true) with the
 * approved cross-pillar teaser content (GET /ai/suggestions,
 * GET /calendar/events?range=today). Web's `home` was always meant to
 * serve both roles (no trangChu/home split here — that split is Mobile-only,
 * per Slice 05 Decision A).
 *
 * Local Product Completion Phase (2026-08-22): the Deal/Doanh nghiệp
 * teaser cards below used to say "Sắp ra mắt" — stale since Slice 06/07
 * shipped both pillars as real, functional pages (`/deal`,
 * `/settings/business`) elsewhere in this same app
 * (LOCAL_PRODUCT_COMPLETION_READINESS_REPORT.md §3). Both now link there.
 */
interface MineInvitation {
  token: string;
  familyName: string;
  expiresAt: string;
}

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §I). Shapes mirror
 * `PublicDiscoveredProduct`/`FeaturedKeywordProducts` in
 * `apps/api/src/product-discovery/product-discovery.service.ts` exactly.
 */
interface FeaturedProduct {
  externalId: string;
  name: string;
  imageUrl: string;
  price: string;
  currency: string;
  /** Raw value from the Accesstrade-backed API — validate before use, see `isSafeHttpUrl`. */
  affiliateUrl: string;
}
interface FeaturedKeywordProducts {
  keywordId: string;
  keywordText: string;
  products: FeaturedProduct[];
}

const FEATURED_GROUPS_COLLAPSED = 12;

export default function HomePage() {
  const router = useRouter();
  const { family, loading: familyLoading, error: familyError, isAuthenticated } = useCurrentFamily({ allowGuest: true });
  const [tasks, setTasks] = useState<TaskRowData[] | null>(null);
  const [events, setEvents] = useState<EventRowData[] | null>(null);
  const [suggestions, setSuggestions] = useState<{ text: string }[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pendingInvitations, setPendingInvitations] = useState<MineInvitation[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<FeaturedKeywordProducts[]>([]);
  const [forYouProducts, setForYouProducts] = useState<FeaturedProduct[]>([]);
  // Feature: hot-products — the API now returns every keyword group (cap
  // raised server-side); the block shows the first FEATURED_GROUPS_COLLAPSED
  // and reveals the rest on "Xem thêm".
  const [showAllFeatured, setShowAllFeatured] = useState(false);

  useEffect(() => {
    if (!family) return;
    Promise.all([
      apiFetch<TaskRowData[]>(`/tasks?familyId=${family.id}&due=today`),
      apiFetch<unknown[]>("/notifications?unread=true"),
      apiFetch<EventRowData[]>(`/calendar/events?familyId=${family.id}&range=today`),
      apiFetch<{ text: string }[]>(`/ai/suggestions?familyId=${family.id}`),
    ])
      .then(([t, n, e, s]) => {
        setTasks(t);
        setUnreadCount(n.length);
        setEvents(e);
        setSuggestions(s);
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Không tải được dữ liệu"));
  }, [family]);

  /**
   * accept-invitation feature (Wave 3, W3-2): BA §14 requires this checked
   * on every Home load, for any authenticated user — including one with no
   * family yet (unlike the block above, this does not wait on `family`, so
   * a recipient who just registered and has zero families still sees an
   * invitation targeting them). Gated on `isAuthenticated` only, mirroring
   * this file's own existing guest gate (§11 AC2/§14 AC4) — the call is
   * never made at all for a guest, not merely hidden after the fact.
   */
  useEffect(() => {
    if (!isAuthenticated) return;
    apiFetch<MineInvitation[]>("/invitations/mine")
      .then(setPendingInvitations)
      .catch(() => setPendingInvitations([]));
  }, [isAuthenticated]);

  /**
   * Feature: ai-product-keywords (ARCHITECTURE.md §I4). Independent,
   * unconditional fetch — never joins the page's existing `Promise.all`
   * (line 45) or sets the page-level `error` state, and has no dependency
   * on `isAuthenticated`/`family` (NFR-1: identical content for every
   * visitor). A failure here must never make the whole Home page appear
   * broken, same reasoning already applied to `pendingInvitations` above.
   */
  useEffect(() => {
    apiFetch<FeaturedKeywordProducts[]>("/home/featured-products")
      .then(setFeaturedProducts)
      .catch(() => setFeaturedProducts([]));
  }, []);

  /**
   * Feature: ai-product-search (ARCHITECTURE.md Decision 3) — "Sản phẩm
   * dành cho bạn." Same independence rule as `featuredProducts` above (own
   * effect, own state, never joins the page's `error`/`Promise.all`): a
   * failure here must not make the rest of Home look broken. Unlike
   * `featuredProducts` this genuinely is authenticated-only (per-user
   * `ai_memory_entries`, JwtAuthGuard-protected route) — gated on
   * `isAuthenticated` exactly like `pendingInvitations` above, so a guest
   * never triggers the call at all (never merely hides the result after the
   * fact).
   */
  useEffect(() => {
    if (!isAuthenticated) {
      setForYouProducts([]);
      return;
    }
    apiFetch<FeaturedProduct[]>("/ai/products/for-you")
      .then(setForYouProducts)
      .catch(() => setForYouProducts([]));
  }, [isAuthenticated]);

  return (
    <NavShell unreadCount={unreadCount}>
      <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", padding: "var(--spacing-16)" }}>Trang chủ</h1>
      {(familyLoading || (family && !tasks && !error)) && (
        <div style={{ padding: "var(--spacing-16)" }}>
          <Skeleton />
        </div>
      )}
      {(familyError || error) && <ErrorState message={familyError ?? error ?? ""} />}
      {/*
        Phase 7B (public-access audit, Owner decision 2026-08-30): guest
        (no session) and "logged in, zero families" are different states
        and need different copy — the old single EmptyState branch used
        the logged-in wording for both, which is misleading for a guest
        who was never asked to log in. No canonical copy exists for this
        new guest state (it couldn't be reached before this pass), so this
        is new but minimal text using only the existing action-primary
        link pattern already used elsewhere in this file (see "Xem tất cả
        nhiệm vụ →" below) — no new color/spacing/component invented.
      */}
      {!isAuthenticated && !familyLoading && (
        <EmptyState message="Đăng nhập để xem việc, sự kiện và gợi ý dành riêng cho gia đình bạn." />
      )}
      {isAuthenticated && family === null && !familyLoading && <EmptyState message="Bạn chưa thuộc gia đình nào." />}
      {!isAuthenticated && !familyLoading && (
        <div style={{ padding: "0 var(--spacing-16) var(--spacing-16)" }}>
          {/* FINAL OWNER GATE: live-caught — this link measured 20px,
              under COMPONENT_SPEC.md's canonical 44px touch target. Same
              `--touch-target-min` token used everywhere else in this
              codebase (Admin's cross-nav links, NavShell's own items). */}
          <Link
            href="/auth/login"
            style={{ display: "inline-flex", alignItems: "center", minHeight: "var(--touch-target-min)", color: "var(--color-action-primary)", fontWeight: 500 }}
          >
            Đăng nhập →
          </Link>
        </div>
      )}

      {/*
        Feature: home-guest-content (2026-09-13). Static pillar-highlight
        cards for a guest, purely additive below the EmptyState/login CTA
        above (kept byte-for-byte unchanged per Owner decision — see
        docs/design.md's "home-guest-content" section). Reuses the exact
        label+Link+Card composite already shipped for the authenticated
        Deal/Doanh nghiệp cards below (lines ~137-163), applied flat across
        all four pillars via the same auto-fit/minmax grid used elsewhere on
        this page — no new component, no new token, no API call.
      */}
      {!isAuthenticated && !familyLoading && (
        <div style={{ marginTop: "var(--spacing-16)", padding: "0 var(--spacing-16) var(--spacing-16)" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
              gap: "var(--spacing-16)",
            }}
          >
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)" }}>KHÁM PHÁ AI</div>
              <Link href="/ai" style={{ textDecoration: "none", color: "inherit" }}>
                <Card>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>Khám phá AI</div>
                      <div style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>Trợ lý AI gợi ý và hỗ trợ, giúp việc nhà nhẹ nhàng hơn.</div>
                    </div>
                    <span>→</span>
                  </div>
                </Card>
              </Link>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)" }}>DEAL DÀNH CHO BẠN</div>
              <Link href="/deal" style={{ textDecoration: "none", color: "inherit" }}>
                <Card>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>Deal Radar</div>
                      <div style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>Theo dõi giá, cảnh báo khi có deal tốt</div>
                    </div>
                    <span>→</span>
                  </div>
                </Card>
              </Link>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)" }}>GIA ĐÌNH</div>
              <Link href="/family" style={{ textDecoration: "none", color: "inherit" }}>
                <Card>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>Gia đình</div>
                      <div style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>Quản lý thành viên, việc nhà và lịch chung cho cả gia đình.</div>
                    </div>
                    <span>→</span>
                  </div>
                </Card>
              </Link>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)" }}>DOANH NGHIỆP</div>
              <Link href="/settings/business" style={{ textDecoration: "none", color: "inherit" }}>
                <Card>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>Doanh nghiệp</div>
                      <div style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>Giải pháp phần mềm cho doanh nghiệp của bạn</div>
                    </div>
                    <span>→</span>
                  </div>
                </Card>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/*
        accept-invitation feature (Wave 3, W3-2): a minimal discovery nudge,
        not a primary content block — placed above the tasks/events grid so
        an authenticated recipient notices it immediately, without competing
        visually with the existing tasks/events/AI/Deal/Doanh nghiệp
        content below. Reuses the existing Card+Link composite already used
        throughout this file for teaser content — no new component/token.
      */}
      {isAuthenticated && pendingInvitations.length > 0 && (
        <div style={{ padding: "0 var(--spacing-16) var(--spacing-16)" }}>
          <Link href={`/invite/${pendingInvitations[0].token}`} style={{ textDecoration: "none", color: "inherit" }}>
            <Card>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {pendingInvitations.length === 1
                      ? `Bạn có lời mời tham gia gia đình ${pendingInvitations[0].familyName}`
                      : `Bạn có ${pendingInvitations.length} lời mời tham gia gia đình đang chờ`}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>Xem chi tiết và phản hồi lời mời</div>
                </div>
                <span>→</span>
              </div>
            </Card>
          </Link>
        </div>
      )}

      {/*
        User Web.dc.html#home responsive: "CSS grid with auto-fit/minmax:
        two columns (tasks+events / AI+family snapshot) on desktop, single
        column on tablet/mobile — same content, no business-logic change."
        auto-fit/minmax(300px,1fr) collapses to 1 column once the viewport
        can't fit two 300px tracks side by side (never forces horizontal
        overflow on real phone widths), matching that rule without a
        hardcoded breakpoint duplicating NavShell's own.
      */}
      {(tasks || family) && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: "var(--spacing-16)",
            padding: "0 var(--spacing-16) var(--spacing-16)",
            alignItems: "start",
          }}
        >
          <div>
            {tasks && (
              <>
                {tasks.length === 0 && <EmptyState message="Không có việc nào hôm nay." />}
                {tasks.map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
                {events && events.map((e) => <EventRow key={e.id} event={e} />)}
                <Link href="/tasks" style={{ display: "block", paddingTop: "var(--spacing-16)", color: "var(--color-action-primary)" }}>
                  Xem tất cả nhiệm vụ →
                </Link>
              </>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-12)" }}>
            {suggestions.length > 0 && (
              <div style={{ display: "flex", gap: "var(--spacing-8)", flexWrap: "wrap" }}>
                {suggestions.map((s, i) => (
                  <AISuggestion key={i} text={s.text} onPress={() => router.push("/ai")} />
                ))}
              </div>
            )}

            {family && (
              <>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)" }}>DEAL DÀNH CHO BẠN</div>
                <Link href="/deal" style={{ textDecoration: "none", color: "inherit" }}>
                  <Card>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>Deal Radar</div>
                        <div style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>Theo dõi giá, cảnh báo khi có deal tốt</div>
                      </div>
                      <span>→</span>
                    </div>
                  </Card>
                </Link>

                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)", marginTop: "var(--spacing-12)" }}>
                  DOANH NGHIỆP
                </div>
                <Link href="/settings/business" style={{ textDecoration: "none", color: "inherit" }}>
                  <Card>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>Doanh nghiệp</div>
                        <div style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>Giải pháp phần mềm cho doanh nghiệp của bạn</div>
                      </div>
                      <span>→</span>
                    </div>
                  </Card>
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      {/*
        Feature: ai-product-search (ARCHITECTURE.md Decision 3). "Sản phẩm
        dành cho bạn" — authenticated-only, gated on BOTH `isAuthenticated`
        and `forYouProducts.length > 0` (the endpoint itself is
        JwtAuthGuard'd, so a guest's fetch never even fires — see the effect
        above). Placed above "Sản phẩm Hot" so a personalized signal (when
        one actually exists) outranks the generic catalog grid. Empty is a
        valid, expected result (Decision 3 step 4: never fabricate/pad) — no
        heading, no empty state, no placeholder, same "no placeholder"
        convention as the "Sản phẩm Hot" block below.
      */}
      {isAuthenticated && forYouProducts.length > 0 && (
        <div style={{ padding: "0 var(--spacing-16) var(--spacing-16)" }}>
          <div style={{ fontSize: "var(--font-size-h3)", fontWeight: "var(--font-weight-h3)", lineHeight: "var(--line-height-h3)", marginBottom: "var(--spacing-8)" }}>
            Sản phẩm dành cho bạn
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
              gap: "var(--spacing-12)",
            }}
          >
            {forYouProducts.filter((p) => isSafeHttpUrl(p.affiliateUrl)).map((p) => (
              <ProductCard
                key={p.externalId}
                image={p.imageUrl}
                name={p.name}
                price={new Intl.NumberFormat("vi-VN", { style: "currency", currency: p.currency }).format(Number(p.price))}
                href={p.affiliateUrl}
              />
            ))}
          </div>
        </div>
      )}

      {/*
        Feature: ai-product-keywords (ARCHITECTURE.md §I1-I3), relabeled +
        upgraded to `ProductCard` by ai-product-search (ARCHITECTURE.md
        Decision 2 — Owner feedback: the old per-keyword uppercase labels
        (IPHONE, SAMSUNG GALAXY, ...) didn't read as one section). Umbrella
        header "Sản phẩm Hot" added; per-keyword sub-labels kept underneath
        it (smaller diff than flattening into one grid, and keyword grouping
        is still useful information, canonical doesn't mandate either way).
        Unconditional new section, rendering identically for every visitor
        regardless of auth state (NFR-1) — placed after the guest pillar
        cards AND the authenticated tasks/events/AI/Deal/Doanh nghiệp
        content above so personal, actionable content always ranks first.
        Empty state = render nothing at all (§I3's explicit "no placeholder"
        decision) — a keyword with zero currently-cached products is already
        omitted server-side, so `featuredProducts` is simply `[]` today (no
        Shopee credentials configured yet) and this whole block has zero
        visual footprint until real data exists.
      */}
      {featuredProducts.length > 0 && (
        <div style={{ padding: "0 var(--spacing-16) var(--spacing-16)" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "var(--spacing-8)",
              marginBottom: "var(--spacing-8)",
            }}
          >
            <div style={{ fontSize: "var(--font-size-h3)", fontWeight: "var(--font-weight-h3)", lineHeight: "var(--line-height-h3)" }}>
              Sản phẩm Hot
            </div>
            <Link
              href="/hot"
              style={{ display: "inline-flex", alignItems: "center", minHeight: "var(--touch-target-min)", color: "var(--color-action-primary)", fontWeight: 500 }}
            >
              Xem tất cả sản phẩm hot →
            </Link>
          </div>
          {(showAllFeatured ? featuredProducts : featuredProducts.slice(0, FEATURED_GROUPS_COLLAPSED)).map((group) => (
            <div key={group.keywordId} style={{ marginBottom: "var(--spacing-16)" }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)" }}>
                {group.keywordText.toUpperCase()}
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                  gap: "var(--spacing-12)",
                  marginTop: "var(--spacing-8)",
                }}
              >
                {group.products.filter((p) => isSafeHttpUrl(p.affiliateUrl)).map((p) => (
                  <ProductCard
                    key={p.externalId}
                    image={p.imageUrl}
                    name={p.name}
                    price={new Intl.NumberFormat("vi-VN", { style: "currency", currency: p.currency }).format(Number(p.price))}
                    href={p.affiliateUrl}
                  />
                ))}
              </div>
            </div>
          ))}
          {featuredProducts.length > FEATURED_GROUPS_COLLAPSED && (
            <Button variant="secondary" onClick={() => setShowAllFeatured((v) => !v)} aria-expanded={showAllFeatured}>
              {showAllFeatured ? "Thu gọn" : `Xem thêm (${featuredProducts.length - FEATURED_GROUPS_COLLAPSED} nhóm)`}
            </Button>
          )}
        </div>
      )}
    </NavShell>
  );
}
