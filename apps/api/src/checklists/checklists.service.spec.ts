import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { ChecklistsService } from "./checklists.service";
import { RequestContext } from "../common/request-context";

describe("ChecklistsService", () => {
  let service: ChecklistsService;
  let checklists: any;
  let items: any;
  let familyMembers: any;
  let audit: any;
  let cache: any;

  const familyId = "family-1";
  const userId = "user-1";
  const ctx: RequestContext = { userId, requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    checklists = {
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: "checklist-1", ...x })),
      find: jest.fn(),
      findOne: jest.fn(async () => ({ id: "checklist-1", familyId, title: "Test" })),
      delete: jest.fn(),
    };
    items = {
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: "item-1", ...x })),
      find: jest.fn(async () => []),
      findOne: jest.fn(),
      count: jest.fn(async () => 0),
      delete: jest.fn(),
    };
    familyMembers = { findOne: jest.fn(async () => ({ id: "m-1", familyId, userId, role: "MEMBER" })) };
    audit = { record: jest.fn() };
    cache = { getOrSet: jest.fn((_key: string, loader: () => Promise<unknown>) => loader()), invalidate: jest.fn(), invalidateMany: jest.fn() };
    service = new ChecklistsService(checklists, items, familyMembers, audit, cache);
  });

  it("rejects access from a non-member", async () => {
    familyMembers.findOne.mockResolvedValueOnce(null);
    await expect(service.list(userId, familyId)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("addItem assigns position based on current item count (append to end)", async () => {
    items.count.mockResolvedValueOnce(2);
    const item = await service.addItem(userId, "checklist-1", { label: "Mua vé" }, ctx);
    expect(item).toEqual(expect.objectContaining({ position: 2, label: "Mua vé" }));
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CHECKLIST_ITEM_ADD", resourceId: "checklist-1" }));
    expect(cache.invalidate).toHaveBeenCalledWith("checklists:detail:checklist-1");
  });

  it("completeItem sets completedAt", async () => {
    items.findOne.mockResolvedValue({ id: "item-1", checklistId: "checklist-1", label: "Test", position: 0, completedAt: null });
    const result = await service.completeItem(userId, "checklist-1", "item-1", ctx);
    expect(result.completedAt).toBeInstanceOf(Date);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CHECKLIST_ITEM_COMPLETE", metadata: { itemId: "item-1" } }));
  });

  it("throws NotFoundException for an item that doesn't belong to the checklist", async () => {
    items.findOne.mockResolvedValue(null);
    await expect(service.completeItem(userId, "checklist-1", "missing-item", ctx)).rejects.toBeInstanceOf(NotFoundException);
  });

  it("updateItem can reorder via position and writes CHECKLIST_ITEM_UPDATE", async () => {
    items.findOne.mockResolvedValue({ id: "item-1", checklistId: "checklist-1", label: "Test", position: 0, completedAt: null });
    const result = await service.updateItem(userId, "checklist-1", "item-1", { position: 5 }, ctx);
    expect(result.position).toBe(5);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CHECKLIST_ITEM_UPDATE", metadata: { itemId: "item-1" } }));
  });

  it("create writes CHECKLIST_CREATE and invalidates the family list cache", async () => {
    await service.create(userId, { familyId, title: "New" } as any, ctx);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CHECKLIST_CREATE", resourceId: "checklist-1" }));
    expect(cache.invalidate).toHaveBeenCalledWith(`checklists:list:${familyId}`);
  });

  it("update writes CHECKLIST_UPDATE", async () => {
    await service.update(userId, "checklist-1", { title: "Renamed" } as any, ctx);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CHECKLIST_UPDATE", resourceId: "checklist-1" }));
  });

  it("delete writes CHECKLIST_DELETE", async () => {
    await service.delete(userId, "checklist-1", ctx);
    expect(checklists.delete).toHaveBeenCalledWith("checklist-1");
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CHECKLIST_DELETE", resourceId: "checklist-1" }));
  });

  it("deleteItem writes CHECKLIST_ITEM_DELETE", async () => {
    items.findOne.mockResolvedValue({ id: "item-1", checklistId: "checklist-1" });
    await service.deleteItem(userId, "checklist-1", "item-1", ctx);
    expect(items.delete).toHaveBeenCalledWith("item-1");
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CHECKLIST_ITEM_DELETE" }));
  });
});
