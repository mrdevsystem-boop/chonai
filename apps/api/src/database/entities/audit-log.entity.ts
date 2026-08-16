import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * Approved schema, C17 (FINAL_AI_CODING_HANDOFF.md §19):
 * id, actor_user_id, actor_type, action, resource_type, resource_id,
 * family_id, request_id, ip_address, user_agent, metadata, created_at.
 * Append-only — no update/delete path is exposed anywhere in the app.
 * NEVER write passwords, OTPs, access/refresh tokens, API keys, or other
 * secret values into `metadata` (FINAL_AI_CODING_HANDOFF.md §35).
 */
@Entity("audit_logs")
@Index(["familyId"])
@Index(["actorUserId"])
export class AuditLog {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", nullable: true, name: "actor_user_id" })
  actorUserId!: string | null;

  @Column({ type: "varchar", length: 32, name: "actor_type" })
  actorType!: "USER" | "ADMIN" | "SYSTEM";

  @Column({ type: "varchar", length: 80 })
  action!: string;

  @Column({ type: "varchar", length: 80, name: "resource_type" })
  resourceType!: string;

  @Column({ type: "varchar", length: 80, nullable: true, name: "resource_id" })
  resourceId!: string | null;

  @Column({ type: "uuid", nullable: true, name: "family_id" })
  familyId!: string | null;

  @Column({ type: "varchar", length: 80, name: "request_id" })
  requestId!: string;

  @Column({ type: "varchar", length: 64, nullable: true, name: "ip_address" })
  ipAddress!: string | null;

  @Column({ type: "text", nullable: true, name: "user_agent" })
  userAgent!: string | null;

  @Column({ type: "jsonb", nullable: true })
  metadata!: Record<string, unknown> | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
