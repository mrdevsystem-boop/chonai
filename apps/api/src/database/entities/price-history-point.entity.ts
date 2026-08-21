import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/** CHONAI_API_DB_CONTRACT.md §2 (DEAL RADAR) — shared with Shopping, not duplicated. */
@Entity("price_history_points")
@Index(["productId", "observedAt"])
export class PriceHistoryPoint {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "product_id" })
  productId!: string;

  /** null = aggregate/best-price point across merchants. */
  @Column({ type: "uuid", nullable: true, name: "merchant_id" })
  merchantId!: string | null;

  @Column({ type: "numeric", precision: 14, scale: 2 })
  price!: string;

  @Column({ type: "timestamptz", name: "observed_at" })
  observedAt!: Date;
}
