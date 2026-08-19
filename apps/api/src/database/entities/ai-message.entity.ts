import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * Approved table (DATABASE.md: `ai_messages`). `role` matches the AIMessage
 * component's exact prop values (COMPONENT_SPEC.md: Variants user/assistant)
 * — never a third value, never renamed.
 */
export type AiMessageRole = "user" | "assistant";

@Entity("ai_messages")
@Index(["conversationId", "createdAt"])
export class AiMessage {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "conversation_id" })
  conversationId!: string;

  @Column({ type: "varchar", length: 16 })
  role!: AiMessageRole;

  @Column({ type: "text" })
  content!: string;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
