import { Column, Entity, PrimaryColumn } from "typeorm";

/**
 * CHONAI_API_DB_CONTRACT.md §2 — SOURCE-DERIVED existence only (free tier
 * cap 50 items / unlimited "CHỌNAI Pro"); billing amount/cycle/processor
 * SOURCE NOT PROVIDED, not modeled. `watchlist_limit` is stored but not
 * enforced at the API layer in Slice 06 — no canonical document specifies
 * an error code/behavior for exceeding it, and inventing one is out of
 * scope (see SLICE_06_IMPLEMENTATION_REPORT.md).
 */
export enum SubscriptionPlan {
  FREE = "free",
  PRO = "pro",
}

@Entity("user_subscriptions")
export class UserSubscription {
  @PrimaryColumn({ type: "uuid", name: "user_id" })
  userId!: string;

  @Column({ type: "enum", enum: SubscriptionPlan, default: SubscriptionPlan.FREE })
  plan!: SubscriptionPlan;

  /** null = unlimited (pro). 50 for free, per contract. */
  @Column({ type: "int", nullable: true, name: "watchlist_limit" })
  watchlistLimit!: number | null;

  @Column({ type: "timestamptz", nullable: true, name: "started_at" })
  startedAt!: Date | null;
}
