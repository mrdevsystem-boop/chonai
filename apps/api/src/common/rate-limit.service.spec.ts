import { RateLimitService } from "./rate-limit.service";

describe("RateLimitService", () => {
  let service: RateLimitService;
  let redis: any;
  const store = new Map<string, { value: number; ttl: number | null }>();

  function makeRedis() {
    return {
      incr: jest.fn(async (key: string) => {
        const entry = store.get(key) ?? { value: 0, ttl: null };
        entry.value += 1;
        store.set(key, entry);
        return entry.value;
      }),
      expire: jest.fn(async (key: string, seconds: number) => {
        const entry = store.get(key);
        if (entry) entry.ttl = seconds;
      }),
      ttl: jest.fn(async (key: string) => {
        const entry = store.get(key);
        if (!entry) return -2;
        return entry.ttl ?? -1;
      }),
    };
  }

  beforeEach(() => {
    store.clear();
    redis = makeRedis();
    service = new RateLimitService(redis);
  });

  it("normal first request: is allowed and receives a TTL", async () => {
    const result = await service.checkAndIncrement("k", 3, 60);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(2);
    expect(redis.expire).toHaveBeenCalledWith("k", 60);
    expect(await redis.ttl("k")).toBe(60);
  });

  it("subsequent requests within the limit: allowed, remaining decrements, TTL not reassigned once already set", async () => {
    await service.checkAndIncrement("k", 3, 60);
    redis.expire.mockClear();
    const r2 = await service.checkAndIncrement("k", 3, 60);
    const r3 = await service.checkAndIncrement("k", 3, 60);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(true);
    expect(r3.remaining).toBe(0);
    // TTL was already valid after the first call, so no repair EXPIRE was needed.
    expect(redis.expire).not.toHaveBeenCalled();
  });

  it("limit exceeded: blocked with a positive retryAfterSeconds", async () => {
    await service.checkAndIncrement("k", 2, 60);
    await service.checkAndIncrement("k", 2, 60);
    const blocked = await service.checkAndIncrement("k", 2, 60);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("TTL exists immediately after the first hit (not only after N hits)", async () => {
    await service.checkAndIncrement("k", 5, 60);
    expect(await redis.ttl("k")).toBe(60);
  });

  it("tracks separate keys independently", async () => {
    await service.checkAndIncrement("phone-a", 1, 60);
    const resultB = await service.checkAndIncrement("phone-b", 1, 60);
    expect(resultB.allowed).toBe(true);
  });

  describe("concurrent requests", () => {
    it("N concurrent calls on a brand-new key produce exactly `limit` allowed and the rest blocked, with no double-count or lost update", async () => {
      const limit = 3;
      const results = await Promise.all(Array.from({ length: 10 }, () => service.checkAndIncrement("concurrent-key", limit, 60)));
      const allowedCount = results.filter((r) => r.allowed).length;
      expect(allowedCount).toBe(limit);
      expect(results.filter((r) => !r.allowed).length).toBe(7);
      // Every concurrent caller must still observe a valid, positive TTL —
      // none of them should ever see the key without one.
      expect(await redis.ttl("concurrent-key")).toBeGreaterThan(0);
    });
  });

  describe("EXPIRE failure/recovery behavior (P1-2 — the key must never become permanently locked)", () => {
    it("repairs a key that already exists with a count but no TTL (simulating a prior lost EXPIRE)", async () => {
      // Simulate the exact P1-2 scenario: a previous call's EXPIRE was lost,
      // leaving a counted-but-immortal key — as if it were created by the
      // *old*, buggy implementation.
      store.set("stale-key", { value: 1, ttl: null }); // ttl() will report -1

      const result = await service.checkAndIncrement("stale-key", 5, 60);

      expect(result.allowed).toBe(true);
      expect(redis.expire).toHaveBeenCalledWith("stale-key", 60);
      expect(await redis.ttl("stale-key")).toBe(60);
    });

    it("a single transient EXPIRE failure does not permanently lock the key — the very next call repairs it", async () => {
      // First call: force the repair-path EXPIRE to fail once (e.g. a
      // transient Redis error), simulating exactly the failure mode P1-2
      // was filed against.
      redis.expire.mockImplementationOnce(async () => {
        throw new Error("simulated transient Redis error");
      });

      // The key doesn't exist yet, so ttl() returns -2 (< 0), triggering the
      // repair path, which is the one rigged to fail this one time.
      await expect(service.checkAndIncrement("recoverable-key", 5, 60)).rejects.toThrow("simulated transient Redis error");

      // The INCR before the failed EXPIRE still happened (Redis-side state
      // is not rolled back by a later command failing), so the key now
      // exists with a count but, because the repair failed, still no TTL —
      // exactly the "leaked counter" state. The critical property is that
      // this is *not permanent*: the very next call must detect and repair it.
      expect(await redis.ttl("recoverable-key")).toBe(-1);

      const second = await service.checkAndIncrement("recoverable-key", 5, 60);
      expect(second.allowed).toBe(true);
      expect(await redis.ttl("recoverable-key")).toBe(60);

      // And the counter continues to function normally afterward, correctly
      // reaching the limit rather than being stuck or bypassed.
      await service.checkAndIncrement("recoverable-key", 5, 60);
      await service.checkAndIncrement("recoverable-key", 5, 60);
      const fifth = await service.checkAndIncrement("recoverable-key", 5, 60);
      const sixth = await service.checkAndIncrement("recoverable-key", 5, 60);
      expect(fifth.allowed).toBe(true);
      expect(sixth.allowed).toBe(false);
    });
  });
});
