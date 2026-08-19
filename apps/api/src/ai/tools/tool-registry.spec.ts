import { ToolRegistry } from "./tool-registry";
import { RequestContext } from "../../common/request-context";

describe("ToolRegistry (Slice 04 first tool set)", () => {
  let tasks: any;
  let calendar: any;
  let checklists: any;
  let shopping: any;
  let registry: ToolRegistry;
  const ctx: RequestContext = { userId: "u-1", requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    tasks = { create: jest.fn(async () => ({ id: "task-1", title: "Mua sữa" })), complete: jest.fn(async () => ({ id: "task-1", title: "Mua sữa" })) };
    calendar = { create: jest.fn(async () => ({ id: "event-1", title: "Họp" })) };
    checklists = { create: jest.fn(async () => ({ id: "cl-1", title: "Đi chợ" })), addItem: jest.fn(async () => ({ id: "item-1", label: "Trứng" })) };
    shopping = {
      createList: jest.fn(async () => ({ id: "list-1", name: "Mua sắm" })),
      addItem: jest.fn(async () => ({ id: "sitem-1", name: "Sữa" })),
    };
    registry = new ToolRegistry(tasks, calendar, checklists, shopping);
  });

  it("lists all 7 tool definitions with JSON-schema parameters", () => {
    const defs = registry.list();
    expect(defs.map((d) => d.name).sort()).toEqual(
      [
        "add_checklist_item",
        "add_shopping_item",
        "complete_task",
        "create_calendar_event",
        "create_checklist",
        "create_shopping_list",
        "create_task",
      ].sort()
    );
    for (const def of defs) {
      expect(def.parameters).toHaveProperty("type", "object");
      expect(def.parameters).toHaveProperty("properties");
    }
  });

  describe("validate", () => {
    it("accepts a well-formed create_task payload", async () => {
      const result = await registry.validate("create_task", { title: "Mua sữa" });
      expect(result.valid).toBe(true);
      expect(result.payload).toEqual({ title: "Mua sữa" });
    });

    it("rejects create_task missing the required title", async () => {
      const result = await registry.validate("create_task", {});
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it("rejects fields not declared on the tool's DTO (forbidNonWhitelisted)", async () => {
      const result = await registry.validate("create_task", { title: "Mua sữa", dropTableUsers: true });
      expect(result.valid).toBe(false);
    });

    it("rejects an invalid enum value for priority", async () => {
      const result = await registry.validate("create_task", { title: "Mua sữa", priority: "SUPER_URGENT" });
      expect(result.valid).toBe(false);
    });

    it("rejects a malformed UUID for complete_task", async () => {
      const result = await registry.validate("complete_task", { taskId: "not-a-uuid" });
      expect(result.valid).toBe(false);
    });

    it("returns invalid for an unknown tool name", async () => {
      const result = await registry.validate("delete_everything", {});
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain("Unknown tool");
    });
  });

  describe("execute", () => {
    it("create_task calls TasksService.create with the family id merged in", async () => {
      await registry.execute("create_task", "u-1", "fam-1", { title: "Mua sữa" }, ctx);
      expect(tasks.create).toHaveBeenCalledWith("u-1", { familyId: "fam-1", title: "Mua sữa" }, ctx);
    });

    it("complete_task calls TasksService.complete with the task id, not the family id", async () => {
      await registry.execute("complete_task", "u-1", "fam-1", { taskId: "task-1" }, ctx);
      expect(tasks.complete).toHaveBeenCalledWith("u-1", "task-1", ctx);
    });

    it("add_checklist_item calls ChecklistsService.addItem with only {label}", async () => {
      await registry.execute("add_checklist_item", "u-1", "fam-1", { checklistId: "cl-1", label: "Trứng" }, ctx);
      expect(checklists.addItem).toHaveBeenCalledWith("u-1", "cl-1", { label: "Trứng" }, ctx);
    });

    it("add_shopping_item calls ShoppingService.addItem with {name, quantity}", async () => {
      await registry.execute("add_shopping_item", "u-1", "fam-1", { shoppingListId: "list-1", name: "Sữa", quantity: "2 hộp" }, ctx);
      expect(shopping.addItem).toHaveBeenCalledWith("u-1", "list-1", { name: "Sữa", quantity: "2 hộp" }, ctx);
    });

    it("throws for an unknown tool name", async () => {
      await expect(registry.execute("nonexistent", "u-1", "fam-1", {}, ctx)).rejects.toThrow("Unknown tool");
    });
  });

  it("titleFor produces a human-readable AIActionCard title", () => {
    expect(registry.titleFor("create_task", { title: "Mua sữa" })).toBe("Create task: Mua sữa");
    expect(registry.titleFor("complete_task", { taskId: "task-1" })).toBe("Complete task task-1");
  });
});
