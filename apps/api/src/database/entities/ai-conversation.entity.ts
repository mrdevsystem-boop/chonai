import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

/**
 * Approved table (family-os-mvp-spec/docs/DATABASE.md: `ai_conversations`).
 * Column shapes beyond the table name are not specified anywhere — delegated
 * under Appendix F, same pattern as every prior slice's new tables.
 * Scoped to a single user within a single family (a personal AI thread, not
 * a shared family inbox) — `userId` is the conversation owner; `familyId` is
 * the RBAC scope the AI Gateway's tools operate within for this thread.
 */
@Entity("ai_conversations")
@Index(["userId", "familyId"])
export class AiConversation {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "family_id" })
  familyId!: string;

  @Column({ type: "uuid", name: "user_id" })
  userId!: string;

  @Column({ type: "varchar", length: 200, nullable: true })
  title!: string | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
