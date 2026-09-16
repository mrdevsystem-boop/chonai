import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

/**
 * Feature: ai-product-keywords (docs/features/ai-product-keywords/ARCHITECTURE.md
 * §B1). Admin-curated search keyword ("sữa cho bé", "máy lọc nước") that the
 * background refresh job (ProductKeywordRefreshProcessor) resolves into real
 * Accesstrade products, cached in DiscoveredProductCache.
 *
 * Deliberately NO `family_id` column — an explicit, documented deviation from
 * chonai-sa.md's standing "family-scoped tables carry family_id" rule. This
 * content is platform-wide, not family-scoped: per NFR-1
 * (USE_CASES.md §5) every visitor sees the identical set of keyword-driven
 * product sections regardless of auth/family state. Same reasoning and
 * precedent as the (reverted) admin-ai-prompts feature's own
 * `ai_suggested_prompts` table, which also carries no family_id.
 */
@Entity("ai_search_keywords")
@Index("IDX_ai_search_keywords_active_order", ["isActive", "order", "createdAt"])
export class AiSearchKeyword {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 100 })
  text!: string;

  /**
   * The Accesstrade merchant identifier this keyword is scoped to (e.g.
   * "lazada", "30shine_store") — required together with `text` since
   * Accesstrade's `/v1/datafeeds` has no server-side free-text search
   * (confirmed live — ARCHITECTURE.md §B1/§C1). No FK: Accesstrade owns the
   * campaign catalog, not CHỌNAI.
   */
  @Column({ type: "varchar", length: 100 })
  campaign!: string;

  /**
   * TypeScript field named `order` (matches the Admin API/DTO shape exactly),
   * mapped to the physical column `display_order` — Postgres allows a column
   * literally named `order` only if every reference quotes it; avoiding that
   * footgun for raw SQL/psql inspection, same naming convention the
   * (reverted) admin-ai-prompts design already established.
   */
  @Column({ type: "int", default: 0, name: "display_order" })
  order!: number;

  @Column({ type: "boolean", default: true, name: "is_active" })
  isActive!: boolean;

  @Column({ type: "uuid", nullable: true, name: "created_by_admin_id" })
  createdByAdminId!: string | null;

  /** NULL = "chưa cập nhật" (never resolved). Non-null = resolved at least once (UC-11). */
  @Column({ type: "timestamptz", nullable: true, name: "last_resolved_at" })
  lastResolvedAt!: Date | null;

  /**
   * NULL alongside a null lastResolvedAt = never resolved; 0 = "không có sản
   * phẩm phù hợp" (resolved, zero matches — UC-09); >0 = "N sản phẩm".
   * Denormalized here so the Admin list never needs to join against
   * discovered_product_cache just to render its status column.
   */
  @Column({ type: "int", nullable: true, name: "last_resolved_product_count" })
  lastResolvedProductCount!: number | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
