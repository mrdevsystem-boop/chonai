import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { MemoryService } from "./memory.service";
import { AiMemoryCategory } from "../database/entities/ai-memory-entry.entity";
import { RequestContext } from "../common/request-context";

describe("MemoryService", () => {
  let entries: any;
  let audit: any;
  let service: MemoryService;

  const userId = "u-1";
  const ctx: RequestContext = { userId, requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    entries = {
      find: jest.fn(async () => []),
      findOne: jest.fn(async () => ({ id: "mem-1", userId, category: AiMemoryCategory.SHOPPING, summary: "Likes Samsung TVs", itemRef: null, createdAt: new Date() })),
      delete: jest.fn(async () => ({ affected: 1 })),
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: "mem-new", ...x })),
    };
    audit = { record: jest.fn() };
    service = new MemoryService(entries, audit);
  });

  describe("list", () => {
    it("filters by userId only when no category is given", async () => {
      await service.list(userId);
      expect(entries.find).toHaveBeenCalledWith(expect.objectContaining({ where: { userId } }));
    });

    it("filters by userId + category when given", async () => {
      await service.list(userId, AiMemoryCategory.BUSINESS);
      expect(entries.find).toHaveBeenCalledWith(expect.objectContaining({ where: { userId, category: AiMemoryCategory.BUSINESS } }));
    });
  });

  describe("deleteOne (hard delete, Owner Decision 3)", () => {
    it("physically deletes the row via Repository.delete — no soft-delete/tombstone", async () => {
      await service.deleteOne(userId, "mem-1", ctx);
      expect(entries.delete).toHaveBeenCalledWith({ id: "mem-1" });
    });

    it("404s for a nonexistent entry", async () => {
      entries.findOne.mockResolvedValueOnce(undefined);
      await expect(service.deleteOne(userId, "missing", ctx)).rejects.toBeInstanceOf(NotFoundException);
      expect(entries.delete).not.toHaveBeenCalled();
    });

    it("rejects deleting another user's entry", async () => {
      entries.findOne.mockResolvedValueOnce({ id: "mem-1", userId: "someone-else", category: AiMemoryCategory.SHOPPING });
      await expect(service.deleteOne(userId, "mem-1", ctx)).rejects.toBeInstanceOf(ForbiddenException);
      expect(entries.delete).not.toHaveBeenCalled();
    });

    it("audits the deletion but never includes the summary/itemRef content in metadata", async () => {
      await service.deleteOne(userId, "mem-1", ctx);
      const call = audit.record.mock.calls[0][0];
      expect(call.action).toBe("AI_MEMORY_DELETE_ONE");
      expect(call.metadata).toEqual({ category: AiMemoryCategory.SHOPPING });
      expect(JSON.stringify(call.metadata)).not.toContain("Likes Samsung TVs");
    });
  });

  describe("deleteAll (hard delete, Owner Decision 3)", () => {
    it("physically deletes all of the user's rows via Repository.delete", async () => {
      await service.deleteAll(userId, ctx);
      expect(entries.delete).toHaveBeenCalledWith({ userId });
    });

    it("audits the deletion with only a count, never row content", async () => {
      entries.delete.mockResolvedValueOnce({ affected: 3 });
      await service.deleteAll(userId, ctx);
      const call = audit.record.mock.calls[0][0];
      expect(call.action).toBe("AI_MEMORY_DELETE_ALL");
      expect(call.metadata).toEqual({ deletedCount: 3 });
    });
  });

  describe("exportAll", () => {
    it("returns all of the user's entries with an exportedAt timestamp", async () => {
      entries.find.mockResolvedValueOnce([{ id: "mem-1", userId, category: AiMemoryCategory.SHOPPING, summary: "x", itemRef: null, createdAt: new Date() }]);
      const result = await service.exportAll(userId);
      expect(result.items).toHaveLength(1);
      expect(typeof result.exportedAt).toBe("string");
    });
  });

  describe("recordEntry (the AI Gateway's sole write path)", () => {
    it("persists a new entry for the given user/category/summary", async () => {
      await service.recordEntry(userId, { category: AiMemoryCategory.SHOPPING, summary: "Prefers Samsung TVs" });
      expect(entries.save).toHaveBeenCalledWith(expect.objectContaining({ userId, category: AiMemoryCategory.SHOPPING, summary: "Prefers Samsung TVs", itemRef: null }));
    });
  });
});
