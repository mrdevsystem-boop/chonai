import { PreferencesService } from "./preferences.service";

describe("PreferencesService", () => {
  let prefs: any;
  let cache: any;
  let service: PreferencesService;

  const userId = "u-1";

  beforeEach(() => {
    prefs = {
      findOne: jest.fn(async () => null),
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ userId, interests: [], preferredChannels: [], budgetRange: null, updatedAt: new Date(), ...x })),
    };
    cache = { getOrSet: jest.fn((_key: string, loader: () => Promise<unknown>) => loader()), invalidate: jest.fn() };
    service = new PreferencesService(prefs, cache);
  });

  describe("get", () => {
    it("lazily creates and persists a row on first read", async () => {
      const result = await service.get(userId);
      expect(prefs.save).toHaveBeenCalledWith(expect.objectContaining({ userId, interests: [], preferredChannels: [] }));
      expect(result.userId).toBe(userId);
    });

    it("returns the existing row without creating a new one", async () => {
      prefs.findOne.mockResolvedValueOnce({ userId, interests: ["tech"], preferredChannels: ["shopee"], budgetRange: "5-20M", updatedAt: new Date() });
      const result = await service.get(userId);
      expect(prefs.save).not.toHaveBeenCalled();
      expect(result.interests).toEqual(["tech"]);
    });
  });

  describe("update", () => {
    it("only writes the 3 approved fields (Owner Decision 5) — reserved fields are untouched", async () => {
      prefs.findOne.mockResolvedValueOnce({
        userId,
        interests: [],
        preferredChannels: [],
        budgetRange: null,
        purchaseTimeOfDay: "evening",
        productPriority: "durability",
        comparesPriceBeforeBuying: true,
        tracksPriceBeforeBuying: true,
        updatedAt: new Date(),
      });

      await service.update(userId, { interests: ["laptop"], budgetRange: "5-20M", preferredChannels: ["shopee", "tiki"] });

      const saved = prefs.save.mock.calls[0][0];
      expect(saved.interests).toEqual(["laptop"]);
      expect(saved.budgetRange).toBe("5-20M");
      expect(saved.preferredChannels).toEqual(["shopee", "tiki"]);
      expect(saved.purchaseTimeOfDay).toBe("evening");
      expect(saved.comparesPriceBeforeBuying).toBe(true);
    });

    it("invalidates the read cache after a successful update", async () => {
      await service.update(userId, { interests: ["tech"] });
      expect(cache.invalidate).toHaveBeenCalledWith(`ai-memory:preferences:${userId}`);
    });

    it("leaves fields not present in the DTO unchanged (partial PATCH semantics)", async () => {
      prefs.findOne.mockResolvedValueOnce({ userId, interests: ["tech"], preferredChannels: ["shopee"], budgetRange: "5-20M", updatedAt: new Date() });
      await service.update(userId, { budgetRange: "20-50M" });
      const saved = prefs.save.mock.calls[0][0];
      expect(saved.interests).toEqual(["tech"]);
      expect(saved.preferredChannels).toEqual(["shopee"]);
      expect(saved.budgetRange).toBe("20-50M");
    });
  });
});
