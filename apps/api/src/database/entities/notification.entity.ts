import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

export enum NotificationType {
  TASK_ASSIGNED = "TASK_ASSIGNED",
  TASK_COMPLETED = "TASK_COMPLETED",
  FAMILY_INVITATION = "FAMILY_INVITATION",
  /** Slice 02 (calendar reminders) — added via ALTER TYPE in the Slice 02 migration. */
  CALENDAR_REMINDER = "CALENDAR_REMINDER",
  /** Slice 06 (Deal Radar price-check) — added via ALTER TYPE in the Slice 06 migration. */
  PRICE_ALERT_TRIGGERED = "PRICE_ALERT_TRIGGERED",
}

@Entity("notifications")
@Index(["userId", "readAt"])
export class Notification {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  /**
   * Natural key for worker idempotency (§14 — "every job handler must be
   * safe to run twice"). Unique + nullable: rows created outside the queue
   * (none exist in Slice 01, kept for forward-compatibility) may omit it.
   */
  @Index({ unique: true, where: "dedupe_key IS NOT NULL" })
  @Column({ type: "varchar", length: 200, nullable: true, name: "dedupe_key" })
  dedupeKey!: string | null;

  @Column({ type: "uuid", name: "user_id" })
  userId!: string;

  @Column({ type: "uuid", nullable: true, name: "family_id" })
  familyId!: string | null;

  @Column({ type: "enum", enum: NotificationType })
  type!: NotificationType;

  @Column({ type: "varchar", length: 200 })
  title!: string;

  @Column({ type: "text", nullable: true })
  body!: string | null;

  @Column({ type: "jsonb", nullable: true })
  metadata!: Record<string, unknown> | null;

  @Column({ type: "timestamptz", nullable: true, name: "read_at" })
  readAt!: Date | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
