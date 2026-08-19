import { ForbiddenException } from "@nestjs/common";
import { ShoppingService } from "./shopping.service";
import { ShoppingItemStatus } from "../database/entities/shopping-item.entity";
import { RequestContext } from "../common/request-context";

describe("ShoppingService", () => {
  let service: ShoppingService;
  let lists: any;
  let items: any;
  let familyMembers: any;
  let audit: any;
  let cache: any;

  const familyId = "family-1";
  const userId = "user-1";
  const ctx: RequestContext = { userId, requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    lists = {
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: "list-1", ...x })),
      find: jest.fn(),
      findOne: jest.fn(async () => ({ id: "list-1", familyId, name: "Test" })),
    };
    items = {
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: "item-1", ...x })),
      find: jest.fn(async () => []),
      findOne: jest.fn(),
      delete: jest.fn(),
    };
    familyMembers = { findOne: jest.fn(async () => ({ id: "m-1", familyId, userId, role: "MEMBER" })) };
    audit = { record: jest.fn() };
    cache = { getOrSet: jest.fn((_key: string, loader: () => Promise<unknown>) => loader()), invalidate: jest.fn(), invalidateMany: jest.fn() };
    service = new ShoppingService(lists, items, familyMembers, audit, cache);
  });

  it("rejects access from a non-member", async () => {
    familyMembers.findOne.mockResolvedValueOnce(null);
    await expect(service.listLists(userId, familyId)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("addItem defaults to no status override (entity default NEEDED applies at the DB layer)", async () => {
    const item = await service.addItem(userId, "list-1", { name: "Sữa", quantity: "2 hộp" }, ctx);
    expect(item).toEqual(expect.objectContaining({ name: "Sữa", quantity: "2 hộp" }));
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "SHOPPING_ITEM_ADD", resourceId: "list-1", familyId }));
    expect(cache.invalidate).toHaveBeenCalledWith("shopping:detail:list-1");
  });

  it("completeItem marks the item PURCHASED", async () => {
    items.findOne.mockResolvedValue({ id: "item-1", shoppingListId: "list-1", name: "Test", status: ShoppingItemStatus.NEEDED });
    const result = await service.completeItem(userId, "item-1", ctx);
    expect(result.status).toBe(ShoppingItemStatus.PURCHASED);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "SHOPPING_ITEM_COMPLETE" }));
  });

  it("B3: updateItem can set status to CANCELLED, and it is stored as-is (no invented UI/filter logic here)", async () => {
    items.findOne.mockResolvedValue({ id: "item-1", shoppingListId: "list-1", name: "Test", status: ShoppingItemStatus.NEEDED });
    const result = await service.updateItem(userId, "item-1", { status: ShoppingItemStatus.CANCELLED }, ctx);
    expect(result.status).toBe(ShoppingItemStatus.CANCELLED);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "SHOPPING_ITEM_UPDATE", metadata: { itemId: "item-1", status: ShoppingItemStatus.CANCELLED } }));
  });

  it("updateItem can move an item to IN_CART", async () => {
    items.findOne.mockResolvedValue({ id: "item-1", shoppingListId: "list-1", name: "Test", status: ShoppingItemStatus.NEEDED });
    const result = await service.updateItem(userId, "item-1", { status: ShoppingItemStatus.IN_CART }, ctx);
    expect(result.status).toBe(ShoppingItemStatus.IN_CART);
  });

  it("createList writes SHOPPING_LIST_CREATE and invalidates the family list cache", async () => {
    await service.createList(userId, { familyId, name: "New list" } as any, ctx);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "SHOPPING_LIST_CREATE", resourceId: "list-1" }));
    expect(cache.invalidate).toHaveBeenCalledWith(`shopping:list:${familyId}`);
  });

  it("deleteItem writes SHOPPING_ITEM_DELETE", async () => {
    items.findOne.mockResolvedValue({ id: "item-1", shoppingListId: "list-1", name: "Test", status: ShoppingItemStatus.NEEDED });
    await service.deleteItem(userId, "item-1", ctx);
    expect(items.delete).toHaveBeenCalledWith("item-1");
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "SHOPPING_ITEM_DELETE" }));
  });
});
