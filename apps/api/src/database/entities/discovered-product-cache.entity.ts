import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §B2). Cache table keyed by
 * `keywordId`, not a JSON blob on AiSearchKeyword — chosen so an
 * `ON DELETE CASCADE` FK (see the migration) gives "delete a keyword -> its
 * cached products vanish" for free (UC-04), and so a successful refresh can
 * be written as a plain DELETE+INSERT inside one transaction (the
 * last-known-good guarantee UC-10 requires: on a vendor failure this table is
 * left completely untouched by ProductKeywordRefreshProcessor).
 *
 * Every row's price/name/image/link is byte-traceable to a real cached
 * Accesstrade API response (UC-06/AC2) — never a literal string an Admin typed.
 */
@Entity("discovered_product_cache")
@Index("IDX_discovered_product_cache_keyword_position", ["keywordId", "position"], { unique: true })
export class DiscoveredProductCache {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "keyword_id" })
  keywordId!: string;

  /** 0..3 — display order within this keyword's capped set, in the order Accesstrade returned results. */
  @Column({ type: "int" })
  position!: number;

  /**
   * Composite "<product_id>::<campaign>" — Accesstrade's own product_id is
   * confirmed live to be scoped per-campaign, not globally unique across
   * campaigns, so the campaign is folded in to make cross-campaign collisions
   * structurally impossible (ARCHITECTURE.md §B2/§C4). Never CHỌNAI-generated.
   * Widened 120 -> 160 to comfortably fit the composite.
   */
  @Column({ type: "varchar", length: 160, name: "external_id" })
  externalId!: string;

  @Column({ type: "varchar", length: 300 })
  name!: string;

  @Column({ type: "text", name: "image_url" })
  imageUrl!: string;

  /** Same precision/scale as DealWatchlistItem.targetPrice, consistent with every other money column in this schema. */
  @Column({ type: "numeric", precision: 14, scale: 2 })
  price!: string;

  @Column({ type: "varchar", length: 8, default: "VND" })
  currency!: string;

  /** The exact, unmodified `aff_link` Accesstrade's API returned — never `url`, never rewritten/proxied (ARCHITECTURE.md §J). */
  @Column({ type: "text", name: "affiliate_url" })
  affiliateUrl!: string;

  /** Per-row capture time, for low-level inspection only — `AiSearchKeyword.lastResolvedAt` is the canonical "last refreshed" field. */
  @Column({ type: "timestamptz", default: () => "now()", name: "fetched_at" })
  fetchedAt!: Date;
}
