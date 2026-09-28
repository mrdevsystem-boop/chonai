import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * Feature: trending-keywords (docs/features/trending-keywords/ARCHITECTURE.md
 * Decision 1). Logs every real product search a user types into AI chat
 * (`AiService`'s `search_products` tool branch, via
 * `ProductDiscoveryService.recordSearchQuery`) — raw analytics input for the
 * trending-keyword aggregation job (Decision 2). Deliberately NOT written
 * from `AiService.getProductsForYou` — that call replays the user's own past
 * memory entries, it is not a new search the user just typed, and logging it
 * would double-count/pollute the trending signal (see the aggregation
 * scheduler's own doc comment).
 *
 * No FK to `users` with `ON DELETE CASCADE` — this is aggregate analytics
 * data, not user-owned content; losing the `user_id` association on account
 * deletion is acceptable, same treatment `audit_logs.actor_user_id` already
 * gets elsewhere in this schema (nullable, no cascade).
 */
@Entity("product_search_queries")
@Index("IDX_product_search_queries_normalized_created", ["queryNormalized", "createdAt"])
export class ProductSearchQuery {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  /** Raw text, exactly as the user typed it. */
  @Column({ type: "varchar", length: 200, name: "query_text" })
  queryText!: string;

  /**
   * `normalize()` (existing NFD-strip helper from accesstrade.provider.ts) —
   * the grouping key the aggregation job's rolling-window query groups by.
   */
  @Column({ type: "varchar", length: 200, name: "query_normalized" })
  queryNormalized!: string;

  /** Nullable: a future guest-search entry point might have no authenticated user. */
  @Column({ type: "uuid", nullable: true, name: "user_id" })
  userId!: string | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
