import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from "typeorm";

export type HotProductSourceName = "tiki" | "manual";

/**
 * Feature: hot-products (docs/features/hot-products/ARCHITECTURE.md). One
 * table for both fetched (`source='tiki'`) and Admin-entered
 * (`source='manual'`) products, so the public read path is a single query.
 *
 * Deliberately NO `family_id` — platform-wide public showcase content, same
 * reasoning as `ai_search_keywords`/`discovered_product_cache`.
 *
 * Every figure here is byte-traceable to the source's real response (or to
 * what an Admin typed for a manual row) — never invented. Unknown is NULL
 * ("not shown"), e.g. Tiki's `list_price: 0` -> NULL, a missing
 * `quantity_sold` -> NULL.
 *
 * Columns the refresh job must NEVER overwrite (Admin-owned):
 * `affiliate_url_override`, `is_hidden`, `is_pinned`.
 */
@Entity("hot_products")
@Unique("UQ_hot_products_source_external_category", ["source", "externalId", "categorySlug"])
@Index("IDX_hot_products_category_hidden_rank", ["categorySlug", "isHidden", "rank"])
export class HotProduct {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  /** 'tiki' | 'manual'. */
  @Column({ type: "varchar", length: 20 })
  source!: HotProductSourceName;

  /** Tiki product id; for manual rows a generated uuid string. */
  @Column({ type: "varchar", length: 160, name: "external_id" })
  externalId!: string;

  @Column({ type: "varchar", length: 40, name: "category_slug" })
  categorySlug!: string;

  @Column({ type: "varchar", length: 300 })
  name!: string;

  @Column({ type: "varchar", length: 120, nullable: true })
  brand!: string | null;

  @Column({ type: "text", name: "image_url" })
  imageUrl!: string;

  /** numeric -> string in the pg driver; converted to Number only at the API edge. */
  @Column({ type: "numeric", precision: 14, scale: 2 })
  price!: string;

  /** NULL when unknown/0 (Tiki quirk) — never fabricated. */
  @Column({ type: "numeric", precision: 14, scale: 2, nullable: true, name: "list_price" })
  listPrice!: string | null;

  @Column({ type: "int", nullable: true, name: "discount_percent" })
  discountPercent!: number | null;

  @Column({ type: "numeric", precision: 3, scale: 2, nullable: true })
  rating!: string | null;

  @Column({ type: "int", default: 0, name: "review_count" })
  reviewCount!: number;

  @Column({ type: "int", nullable: true, name: "sold_count" })
  soldCount!: number | null;

  @Column({ type: "varchar", length: 160, nullable: true, name: "seller_name" })
  sellerName!: string | null;

  /** Canonical, NON-affiliate product URL. The effective (possibly affiliate) link is computed at read time. */
  @Column({ type: "text", name: "product_url" })
  productUrl!: string;

  /** Admin-set; wins over everything. Never exposed raw by the public API — only the resolved `url`. */
  @Column({ type: "text", nullable: true, name: "affiliate_url_override" })
  affiliateUrlOverride!: string | null;

  @Column({ type: "boolean", default: false, name: "is_hidden" })
  isHidden!: boolean;

  @Column({ type: "boolean", default: false, name: "is_pinned" })
  isPinned!: boolean;

  /** Position within the category from the last refresh (1 = hottest); manual rows 1000+. */
  @Column({ type: "int" })
  rank!: number;

  /** Refresh stamp for tiki rows; now() on create/edit for manual rows. */
  @Column({ type: "timestamptz", name: "last_seen_at" })
  lastSeenAt!: Date;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
