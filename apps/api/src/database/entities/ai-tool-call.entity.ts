import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * Approved table (DATABASE.md: `ai_tool_calls`). One row per tool
 * invocation the LLM proposed — kept verbatim (raw, pre-validation
 * arguments) as an audit trail distinct from `ai_actions.payload` (the
 * validated version actually used). Never executed directly from here.
 */
@Entity("ai_tool_calls")
@Index(["actionId"])
export class AiToolCall {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "action_id" })
  actionId!: string;

  @Column({ type: "varchar", length: 80, name: "tool_name" })
  toolName!: string;

  @Column({ type: "jsonb", name: "raw_arguments" })
  rawArguments!: Record<string, unknown>;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
