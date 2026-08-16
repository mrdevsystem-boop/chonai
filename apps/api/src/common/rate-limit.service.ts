import { Inject, Injectable } from "@nestjs/common";
import Redis from "ioredis";
import { REDIS_CLIENT } from "../redis/redis.module";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Generic fixed-window rate limiter on Redis — one of the approved uses
 * (IMPLEMENTATION_PLAN.md §13: "cache, rate limiting, distributed locks,
 * BullMQ backing store, ephemeral session/OTP state"). Every key this
 * writes carries a TTL, per §13's "every cache entry requires a TTL" rule.
 *
 * SLICE_01_SECURITY_FOLLOWUP_REPORT.md P1-2: the original implementation
 * only assigned a TTL once, gated on `count === 1` (the key's first hit).
 * If that one EXPIRE call failed or never ran (a transient Redis error, not
 * only a process crash — each Redis command is its own network round trip,
 * contrary to what an earlier version of this file's comment claimed), the
 * key would keep incrementing forever with no TTL, permanently locking out
 * whatever it was keyed on.
 *
 * Fix: the TTL is checked, and repaired if missing, on **every** call, not
 * only the first. This means the key can never end up permanently without a
 * TTL — even if a repair itself fails on one call, the very next call for
 * that key (which will happen, since that's the only way the counter keeps
 * growing anyway) checks and repairs it again. No Lua scripting or new
 * infrastructure dependency was introduced; this uses only the same three
 * plain Redis commands (`INCR`, `TTL`, `EXPIRE`) the original version used.
 */
@Injectable()
export class RateLimitService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async checkAndIncrement(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const count = await this.redis.incr(key);

    // Guarantee (not just "usually") that this key carries a TTL. A
    // negative TTL means either this is the key's first hit (no TTL
    // assigned yet) or an earlier assignment was lost — both are repaired
    // identically, so there is no special-cased "first hit" branch to get
    // wrong.
    let ttl = await this.redis.ttl(key);
    if (ttl < 0) {
      await this.redis.expire(key, windowSeconds);
      ttl = windowSeconds;
    }

    if (count > limit) {
      return { allowed: false, remaining: 0, retryAfterSeconds: ttl };
    }
    return { allowed: true, remaining: limit - count, retryAfterSeconds: 0 };
  }
}
