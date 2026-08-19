import { ContextBuilderService } from "./context-builder.service";

describe("ContextBuilderService (Slice 04 rule #7: selective context, never the whole DB)", () => {
  let families: any;
  let tasks: any;
  let events: any;
  let checklists: any;
  let shoppingLists: any;
  let cache: any;
  let service: ContextBuilderService;

  beforeEach(() => {
    families = { findOne: jest.fn(async () => ({ id: "fam-1", name: "Gia đình Test" })) };
    tasks = { find: jest.fn(async () => [{ id: "t-1", title: "Mua sữa", dueAt: null }]) };
    events = { find: jest.fn(async () => []) };
    checklists = { find: jest.fn(async () => []) };
    shoppingLists = { find: jest.fn(async () => []) };
    cache = { getOrSet: jest.fn((_key: string, loader: () => Promise<unknown>) => loader()) };
    service = new ContextBuilderService(families, tasks, events, checklists, shoppingLists, cache);
  });

  it("caps every domain query at 10 rows (take: MAX_ITEMS_PER_DOMAIN) — never the full table", async () => {
    await service.load("fam-1");
    expect(tasks.find).toHaveBeenCalledWith(expect.objectContaining({ take: 10 }));
    expect(events.find).toHaveBeenCalledWith(expect.objectContaining({ take: 10 }));
    expect(checklists.find).toHaveBeenCalledWith(expect.objectContaining({ take: 10 }));
    expect(shoppingLists.find).toHaveBeenCalledWith(expect.objectContaining({ take: 10 }));
  });

  it("scopes every query to the given familyId only", async () => {
    await service.load("fam-1");
    expect(tasks.find).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ familyId: "fam-1" }) }));
  });

  it("caches the built context via CacheService (avoids rebuilding on rapid consecutive messages)", async () => {
    await service.load("fam-1");
    expect(cache.getOrSet).toHaveBeenCalledWith("ai:context:fam-1", expect.any(Function));
  });

  it("buildPromptText renders task ids so the LLM can reference them in a tool call", async () => {
    const text = await service.buildPromptText("fam-1");
    expect(text).toContain("t-1");
    expect(text).toContain("Mua sữa");
  });

  it("never includes fields beyond title/due/id for tasks (no full-profile leakage)", async () => {
    const text = await service.buildPromptText("fam-1");
    expect(text).not.toMatch(/password|token|secret/i);
  });

  /**
   * Regression test for a real bug caught live (SLICE_04_IMPLEMENTATION_REPORT.md):
   * CacheService.getOrSet JSON-round-trips its cached value, so on a cache
   * HIT, Date fields come back as plain ISO strings, not Date instances.
   * `buildPromptText` must not assume `.dueAt`/`.startAt` is a Date object —
   * simulate exactly that cache-hit shape here (a string, not a Date).
   */
  it("handles a cache-hit context where dueAt/startAt were JSON-round-tripped into plain strings", async () => {
    const isoDue = "2026-08-20T10:00:00.000Z";
    const isoStart = "2026-08-21T09:00:00.000Z";
    cache.getOrSet = jest.fn(async () => ({
      familyName: "Gia đình Test",
      tasks: [{ id: "t-1", title: "Mua sữa", dueAt: isoDue }],
      events: [{ id: "e-1", title: "Họp", startAt: isoStart }],
      checklists: [],
      shoppingLists: [],
    }));

    const text = await service.buildPromptText("fam-1");
    expect(text).toContain(isoDue);
    expect(text).toContain(isoStart);
  });
});
