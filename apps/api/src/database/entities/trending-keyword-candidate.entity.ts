import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

export enum TrendingKeywordCandidateStatus {
  PENDING = "PENDING",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}

/**
 * Feature: trending-keywords (docs/features/trending-keywords/ARCHITECTURE.md
 * Decision 2/3). Written ONLY by `TrendingKeywordAggregationScheduler` (never
 * touches `ai_search_keywords` directly — Owner's explicit decision: no
 * auto-guessed campaign, ever). A row becomes a real `ai_search_keywords`
 * row only when a PLATFORM_ADMIN approves it via
 * `POST /admin/product-keywords/trending-candidates/:id/approve`, supplying
 * the campaign Accesstrade has no way to guess reliably.
 *
 * `normalizedText` is UNIQUE — this is the DB-level guarantee behind
 * Decision 2 step 2 ("does NOT already exist ... with status PENDING or
 * APPROVED"): a rejected term's row still occupies this unique slot forever
 * (Decision 3: "a rejected term is not reconsidered even if it keeps
 * trending" — reconsideration-after-N-days is an explicitly open item, not
 * built now).
 */
@Entity("trending_keyword_candidates")
@Index("IDX_trending_keyword_candidates_status", ["status"])
export class TrendingKeywordCandidate {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  /** Canonical display text — the most-frequent raw `query_text` for this normalized group. */
  @Column({ type: "varchar", length: 100 })
  text!: string;

  /** Prevents re-inserting a candidate already pending/decided for the same normalized term. */
  @Column({ type: "varchar", length: 100, unique: true, name: "normalized_text" })
  normalizedText!: string;

  /** Count in the aggregation window at last computation — not a lifetime total. */
  @Column({ type: "int", name: "search_count" })
  searchCount!: number;

  @Column({ type: "enum", enum: TrendingKeywordCandidateStatus, default: TrendingKeywordCandidateStatus.PENDING })
  status!: TrendingKeywordCandidateStatus;

  @Column({ type: "timestamptz", name: "first_seen_at" })
  firstSeenAt!: Date;

  @Column({ type: "timestamptz", name: "last_computed_at" })
  lastComputedAt!: Date;

  @Column({ type: "uuid", nullable: true, name: "decided_by_admin_id" })
  decidedByAdminId!: string | null;

  @Column({ type: "timestamptz", nullable: true, name: "decided_at" })
  decidedAt!: Date | null;

  /** Set on APPROVED — FK to the real `ai_search_keywords` row this candidate became. */
  @Column({ type: "uuid", nullable: true, name: "created_ai_search_keyword_id" })
  createdAiSearchKeywordId!: string | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
