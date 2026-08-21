import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/** CHONAI_API_DB_CONTRACT.md §2 — SOURCE-DERIVED (3 alert kinds, 3 channels, 3 frequency modes). */
export enum PriceAlertType {
  TARGET_REACHED = "target_reached",
  PRICE_DROP_AMOUNT = "price_drop_amount",
  PRICE_INCREASE = "price_increase",
}

export enum PriceAlertChannel {
  APP = "app",
  EMAIL = "email",
  SMS = "sms",
}

export enum PriceAlertFrequency {
  IMMEDIATE = "immediate",
  DAILY_DIGEST = "daily_digest",
  WEEKLY_DIGEST = "weekly_digest",
}

export enum PriceAlertStatus {
  ACTIVE = "active",
  TRIGGERED = "triggered",
  CANCELLED = "cancelled",
}

@Entity("price_alerts")
@Index(["productId"])
@Index(["userId"])
export class PriceAlert {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "user_id" })
  userId!: string;

  @Column({ type: "uuid", name: "product_id" })
  productId!: string;

  @Column({ type: "enum", enum: PriceAlertType, name: "alert_type" })
  alertType!: PriceAlertType;

  @Column({ type: "numeric", precision: 14, scale: 2, nullable: true, name: "target_price" })
  targetPrice!: string | null;

  @Column({ type: "enum", enum: PriceAlertChannel, array: true })
  channels!: PriceAlertChannel[];

  @Column({ type: "enum", enum: PriceAlertFrequency, default: PriceAlertFrequency.IMMEDIATE })
  frequency!: PriceAlertFrequency;

  @Column({ type: "time", nullable: true, name: "quiet_hours_start" })
  quietHoursStart!: string | null;

  @Column({ type: "time", nullable: true, name: "quiet_hours_end" })
  quietHoursEnd!: string | null;

  @Column({ type: "enum", enum: PriceAlertStatus, default: PriceAlertStatus.ACTIVE })
  status!: PriceAlertStatus;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
