import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";
import { AppConfig } from "../config/configuration";
import { REDIS_CLIENT } from "../redis/redis.module";
import { MetricsService } from "../observability/metrics.service";

/**
 * Generic read-cache on Redis — one of the approved uses (IMPLEMENTATION_PLAN.md
 * §13: "cache, rate limiting, distributed locks, BullMQ backing store,
 * ephemeral session/OTP state"). Postgres remains the source of truth; a
 * cache miss (or Redis being unavailable) always falls through to the
 * `loader`, per §13's "Redis unavailability degrades gracefully for cache
 * use" rule — this service never throws on a Redis error, it just calls the
 * loader as if nothing was cached.
 *
 * Key convention (§13, finalized in Slice 03): `domain:entity:id`, e.g.
 * `families:detail:<familyId>`, `tasks:list:<familyId>`. Every key carries a
 * TTL (`AppConfig.cacheTtlSeconds`, a documented technical default — see
 * configuration.ts).
 *
 * Invalidation policy (§13, finalized in Slice 03): explicit
 * invalidation-on-mutation, not write-through. Every mutating service method
 * across families/tasks/calendar/checklists/shopping calls `invalidate`/
 * `invalidateMany` for the keys it can affect immediately after the write
 * succeeds. This was picked over write-through because it needs no extra
 * consistency bookkeeping between "what changed" and "what the cache should
 * now contain" — a stale key is simply removed and the next read repopulates
 * it from Postgres.
 */
@Injectable()
export class CacheService {
  private readonly ttlSeconds: number;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    config: ConfigService<AppConfig, true>,
    private readonly metrics: MetricsService
  ) {
    this.ttlSeconds = config.get("cacheTtlSeconds", { infer: true });
  }

  async getOrSet<T>(key: string, loader: () => Promise<T>): Promise<T> {
    try {
      const cached = await this.redis.get(key);
      if (cached !== null) {
        this.metrics.recordCacheResult("hit");
        return JSON.parse(cached) as T;
      }
    } catch {
      // Redis unavailable/erroring — fall through to Postgres, §13.
    }
    this.metrics.recordCacheResult("miss");

    const value = await loader();

    try {
      await this.redis.set(key, JSON.stringify(value), "EX", this.ttlSeconds);
    } catch {
      // Best-effort cache write; a failed SET must never fail the request.
    }

    return value;
  }

  async invalidate(key: string): Promise<void> {
    try {
      await this.redis.del(key);
    } catch {
      // Best-effort; a failed invalidate must never fail the mutation that
      // triggered it. Worst case the entry serves stale data until its TTL
      // expires (bounded by `cacheTtlSeconds`), never indefinitely.
    }
  }

  async invalidateMany(keys: string[]): Promise<void> {
    const unique = [...new Set(keys)];
    if (unique.length === 0) return;
    try {
      await this.redis.del(...unique);
    } catch {
      // See invalidate() above.
    }
  }
}
