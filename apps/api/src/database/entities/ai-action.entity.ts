import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

/** Approved enum (DATABASE.md: "AI action: PROPOSED, CONFIRMED, EXECUTING, COMPLETED, FAILED, CANCELLED"). */
export enum AiActionStatus {
  PROPOSED = "PROPOSED",
  CONFIRMED = "CONFIRMED",
  EXECUTING = "EXECUTING",
  COMPLETED = "COMPLETED",
  FAILED = "FAILED",
  CANCELLED = "CANCELLED",
}

/**
 * Approved table (DATABASE.md: `ai_actions`). Represents one proposed
 * mutation the AI Gateway wants to make on the user's behalf — never
 * executed until the user explicitly confirms (FINAL_AI_CODING_HANDOFF.md
 * §24). `payload` is the validated, schema-checked tool arguments (see
 * `ai/tools/*.dto.ts`); the LLM's raw, pre-validation tool call is kept
 * separately in `ai_tool_calls` for audit/debugging.
 */
@Entity("ai_actions")
@Index(["familyId"])
@Index(["userId"])
export class AiAction {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "conversation_id" })
  conversationId!: string;

  @Column({ type: "uuid", name: "family_id" })
  familyId!: string;

  @Column({ type: "uuid", name: "user_id" })
  userId!: string;

  @Column({ type: "varchar", length: 80, name: "action_type" })
  actionType!: string;

  @Column({ type: "varchar", length: 200 })
  title!: string;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ type: "jsonb" })
  payload!: Record<string, unknown>;

  @Column({ type: "enum", enum: AiActionStatus, default: AiActionStatus.PROPOSED })
  status!: AiActionStatus;

  @Column({ type: "text", nullable: true, name: "result_summary" })
  resultSummary!: string | null;

  @Column({ type: "text", nullable: true, name: "error_message" })
  errorMessage!: string | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
  updatedAt!: Date;
}
