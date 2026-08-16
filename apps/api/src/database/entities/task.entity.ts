import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

/** DATABASE.md: Task: TODO, IN_PROGRESS, COMPLETED, CANCELLED. */
export enum TaskStatus {
  TODO = "TODO",
  IN_PROGRESS = "IN_PROGRESS",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
}

/** DATABASE.md: Priority: LOW, NORMAL, HIGH, URGENT. B1 (URGENT color) is deferred — data layer only. */
export enum TaskPriority {
  LOW = "LOW",
  NORMAL = "NORMAL",
  HIGH = "HIGH",
  URGENT = "URGENT",
}

@Entity("tasks")
@Index(["familyId", "status"])
@Index(["familyId", "assigneeId"])
@Index(["familyId", "dueAt"])
export class Task {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "family_id" })
  familyId!: string;

  @Column({ type: "varchar", length: 200 })
  title!: string;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ type: "uuid", nullable: true, name: "assignee_id" })
  assigneeId!: string | null;

  @Column({ type: "uuid", name: "created_by" })
  createdBy!: string;

  @Column({ type: "enum", enum: TaskPriority, default: TaskPriority.NORMAL })
  priority!: TaskPriority;

  @Column({ type: "enum", enum: TaskStatus, default: TaskStatus.TODO })
  status!: TaskStatus;

  @Column({ type: "timestamptz", nullable: true, name: "due_at" })
  dueAt!: Date | null;

  @Column({ type: "timestamptz", nullable: true, name: "completed_at" })
  completedAt!: Date | null;

  @Column({ type: "timestamptz", nullable: true, name: "cancelled_at" })
  cancelledAt!: Date | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
