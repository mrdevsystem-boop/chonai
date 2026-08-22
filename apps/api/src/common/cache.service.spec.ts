import { CacheService } from "./cache.service";

describe("CacheService (§13: domain:entity:id keys, TTL, invalidate-on-mutation)", () => {
  let redis: any;
  let config: any;
  let metrics: any;
  let service: CacheService;

  beforeEach(() => {
    redis = { get: jest.fn(), set: jest.fn(), del: jest.fn() };
    config = { get: jest.fn(() => 30) };
    metrics = { recordCacheResult: jest.fn() };
    service = new CacheService(redis, config, metrics);
  });

  it("getOrSet calls the loader and caches the result with a TTL on a miss", async () => {
    redis.get.mockResolvedValue(null);
    const loader = jest.fn(async () => ({ id: "x" }));
    const result = await service.getOrSet("families:detail:fam-1", loader);
    expect(result).toEqual({ id: "x" });
    expect(loader).toHaveBeenCalledTimes(1);
    expect(redis.set).toHaveBeenCalledWith("families:detail:fam-1", JSON.stringify({ id: "x" }), "EX", 30);
  });

  it("getOrSet returns the cached value without calling the loader on a hit", async () => {
    redis.get.mockResolvedValue(JSON.stringify({ id: "cached" }));
    const loader = jest.fn(async () => ({ id: "fresh" }));
    const result = await service.getOrSet("families:detail:fam-1", loader);
    expect(result).toEqual({ id: "cached" });
    expect(loader).not.toHaveBeenCalled();
  });

  it("falls through to the loader when Redis errors on read (§13: degrade gracefully, never throw)", async () => {
    redis.get.mockRejectedValue(new Error("ECONNREFUSED"));
    const loader = jest.fn(async () => ({ id: "from-db" }));
    const result = await service.getOrSet("families:detail:fam-1", loader);
    expect(result).toEqual({ id: "from-db" });
  });

  it("a failed cache write never fails the request", async () => {
    redis.get.mockResolvedValue(null);
    redis.set.mockRejectedValue(new Error("ECONNREFUSED"));
    const result = await service.getOrSet("k", async () => "value");
    expect(result).toBe("value");
  });

  it("invalidate deletes the key", async () => {
    await service.invalidate("families:detail:fam-1");
    expect(redis.del).toHaveBeenCalledWith("families:detail:fam-1");
  });

  it("invalidate never throws when Redis errors", async () => {
    redis.del.mockRejectedValue(new Error("ECONNREFUSED"));
    await expect(service.invalidate("k")).resolves.toBeUndefined();
  });

  it("invalidateMany dedupes and deletes multiple keys in one call", async () => {
    await service.invalidateMany(["a", "b", "a"]);
    expect(redis.del).toHaveBeenCalledWith("a", "b");
  });

  it("invalidateMany is a no-op for an empty list", async () => {
    await service.invalidateMany([]);
    expect(redis.del).not.toHaveBeenCalled();
  });
});
