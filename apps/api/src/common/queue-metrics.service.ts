import { Inject, Injectable } from "@nestjs/common";
import Redis from "ioredis";
import { REDIS_CLIENT } from "../redis/redis.module";

/**
 * IMPLEMENTATION_PLAN.md Slice 03: "add monitoring counters (§26 feed)" —
 * §26/§33 Observability itself (dashboards, alerting) is a later/separate
 * slice's job, not this one's. This is deliberately minimal groundwork: a
 * plain Redis INCR per (queue, outcome), readable directly via `redis-cli`
 * or a future dashboard, with no new infrastructure dependency. Counters are
 * cumulative (no TTL, no reset) — they exist to be read, not expired.
 */
@Injectable()
export class QueueMetricsService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async increment(queueName: string, outcome: "completed" | "failed" | "retried"): Promise<void> {
    try {
      await this.redis.incr(`queue-metrics:${queueName}:${outcome}`);
    } catch {
      // Metrics are best-effort — a Redis hiccup must never affect job processing.
    }
  }
}
