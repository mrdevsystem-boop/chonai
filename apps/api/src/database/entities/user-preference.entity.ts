import { Column, Entity, PrimaryColumn, UpdateDateColumn } from "typeorm";

/**
 * CHONAI_API_DB_CONTRACT.md §4 (AI MEMORY) — `user_preferences`. Slice 08
 * Owner Decision 5: the full approved schema exists at the DB layer, but
 * only `interests`/`budgetRange`/`preferredChannels` are exposed through
 * `PATCH /ai-memory/preferences` or any UI this slice. The remaining four
 * columns (`purchaseTimeOfDay`, `productPriority`,
 * `comparesPriceBeforeBuying`, `tracksPriceBeforeBuying`) are reserved/
 * deferred for future AI inference or a future approved UI — never
 * accepted from a request body in this slice, never invented a UI for.
 */
@Entity("user_preferences")
export class UserPreference {
  @PrimaryColumn({ type: "uuid", name: "user_id" })
  userId!: string;

  @Column({ type: "text", array: true, default: () => "'{}'" })
  interests!: string[];

  @Column({ type: "text", nullable: true, name: "budget_range" })
  budgetRange!: string | null;

  @Column({ type: "text", array: true, default: () => "'{}'", name: "preferred_channels" })
  preferredChannels!: string[];

  /** Reserved — not exposed via API/UI in Slice 08 (Owner Decision 5). */
  @Column({ type: "text", nullable: true, name: "purchase_time_of_day" })
  purchaseTimeOfDay!: string | null;

  /** Reserved — not exposed via API/UI in Slice 08 (Owner Decision 5). */
  @Column({ type: "text", nullable: true, name: "product_priority" })
  productPriority!: string | null;

  /** Reserved — not exposed via API/UI in Slice 08 (Owner Decision 5). */
  @Column({ type: "boolean", nullable: true, name: "compares_price_before_buying" })
  comparesPriceBeforeBuying!: boolean | null;

  /** Reserved — not exposed via API/UI in Slice 08 (Owner Decision 5). */
  @Column({ type: "boolean", nullable: true, name: "tracks_price_before_buying" })
  tracksPriceBeforeBuying!: boolean | null;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
