import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/** CHONAI_API_DB_CONTRACT.md §2 — SOURCE-DERIVED 3-tab model. */
export enum DealWatchlistStatus {
  WATCHING = "watching",
  TARGET_REACHED = "target_reached",
  STOPPED = "stopped",
}

@Entity("deal_watchlist_items")
@Index(["userId", "productId"], { unique: true })
@Index(["userId", "status"])
export class DealWatchlistItem {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "user_id" })
  userId!: string;

  @Column({ type: "uuid", name: "product_id" })
  productId!: string;

  @Column({ type: "numeric", precision: 14, scale: 2, nullable: true, name: "target_price" })
  targetPrice!: string | null;

  @Column({ type: "numeric", precision: 14, scale: 2, nullable: true, name: "target_tolerance" })
  targetTolerance!: string | null;

  @Column({ type: "enum", enum: DealWatchlistStatus, default: DealWatchlistStatus.WATCHING })
  status!: DealWatchlistStatus;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
