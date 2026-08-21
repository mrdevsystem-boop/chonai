import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AiMemoryCategory, AiMemoryEntry } from "../database/entities/ai-memory-entry.entity";
import { AuditService } from "../audit/audit.service";
import { RequestContext } from "../common/request-context";

/**
 * CHONAI_API_DB_CONTRACT.md §4 — `ai_memory_entries`, owner-only.
 * `deleteOne`/`deleteAll` are HARD deletes (Slice 08 Owner Decision 3) — no
 * soft-delete/tombstone column exists anywhere on this entity. Deletions
 * are audited (Owner Decision 3), but the audit metadata carries only the
 * entry's `category` (and, for delete-one, its id) — never `summary`/
 * `itemRef`, so deleted memory content itself never lands in `audit_logs`.
 *
 * `recordEntry` is the only write path the AI Gateway is allowed to use —
 * see `AiService`'s memory-extraction step. The LLM never calls this
 * directly; it only ever returns a structured tool-call payload that
 * `AiService` validates (`RememberFactDto`) before calling this method.
 */
@Injectable()
export class MemoryService {
  constructor(
    @InjectRepository(AiMemoryEntry) private readonly entries: Repository<AiMemoryEntry>,
    private readonly audit: AuditService
  ) {}

  async list(userId: string, category?: AiMemoryCategory): Promise<{ items: AiMemoryEntry[] }> {
    const items = await this.entries.find({
      where: category ? { userId, category } : { userId },
      order: { createdAt: "DESC" },
    });
    return { items };
  }

  async deleteOne(userId: string, id: string, ctx: RequestContext): Promise<void> {
    const entry = await this.entries.findOne({ where: { id } });
    if (!entry) throw new NotFoundException("Memory entry not found");
    if (entry.userId !== userId) throw new ForbiddenException("Not your memory entry");

    await this.entries.delete({ id });

    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "AI_MEMORY_DELETE_ONE",
      resourceType: "ai_memory_entry",
      resourceId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { category: entry.category },
    });
  }

  async deleteAll(userId: string, ctx: RequestContext): Promise<void> {
    const result = await this.entries.delete({ userId });

    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "AI_MEMORY_DELETE_ALL",
      resourceType: "ai_memory_entry",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { deletedCount: result.affected ?? 0 },
    });
  }

  async exportAll(userId: string): Promise<{ exportedAt: string; items: AiMemoryEntry[] }> {
    const items = await this.entries.find({ where: { userId }, order: { createdAt: "DESC" } });
    return { exportedAt: new Date().toISOString(), items };
  }

  /**
   * The sole write path for the AI Gateway's memory-extraction step
   * (Owner Decision 1). No RequestContext/audit here — this is a system
   * side-effect of `AI_MESSAGE_SEND` (already audited without content in
   * `AiService.recordMessageAudit`), not a user-initiated mutation.
   */
  async recordEntry(userId: string, data: { category: AiMemoryCategory; summary: string; itemRef?: Record<string, unknown> | null }): Promise<AiMemoryEntry> {
    return this.entries.save(this.entries.create({ userId, category: data.category, summary: data.summary, itemRef: data.itemRef ?? null }));
  }
}
