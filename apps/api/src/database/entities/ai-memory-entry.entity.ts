import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * CHONAI_API_DB_CONTRACT.md §4 (AI MEMORY) — `ai_memory_entries`. Rows are
 * produced by the AI Gateway's best-effort memory-extraction step (Owner
 * Decision 1, Slice 08): `AiService` → LLM structured tool call →
 * backend-validated DTO → `MemoryService.recordEntry` — the LLM itself
 * never writes this table directly. `DELETE /ai-memory/:id` and
 * `DELETE /ai-memory` are HARD deletes (Owner Decision 3) — no soft-delete/
 * tombstone column exists on purpose.
 */
export enum AiMemoryCategory {
  SHOPPING = "shopping",
  FAMILY = "family",
  BUSINESS = "business",
  PREFERENCES = "preferences",
}

@Entity("ai_memory_entries")
@Index(["userId"])
export class AiMemoryEntry {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", name: "user_id" })
  userId!: string;

  @Column({ type: "enum", enum: AiMemoryCategory })
  category!: AiMemoryCategory;

  @Column({ type: "text" })
  summary!: string;

  @Column({ type: "jsonb", nullable: true, name: "item_ref" })
  itemRef!: Record<string, unknown> | null;

  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
}
