import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import Redis from "ioredis";
import { REDIS_CLIENT } from "../redis/redis.module";
import { AI_ACTIONS_QUEUE } from "../ai/queue/ai-actions.constants";
import { REMINDERS_QUEUE } from "../calendar/queue/reminders.constants";
import { PRICE_CHECK_QUEUE } from "../deal-radar/queue/price-check.constants";
import { NOTIFICATIONS_QUEUE } from "../notifications/queue/notifications.constants";
import { MetricsService } from "./metrics.service";

const SAMPLE_INTERVAL_MS = 15_000;
const OUTCOMES = ["completed", "failed", "retried"] as const;

/**
 * Slice 09 Owner Decision 2: "queue metrics" — real BullMQ backlog depth
 * (waiting/active/delayed/failed, via `getJobCounts()`) plus the cumulative
 * completed/failed/retried counters the Slice 03 `QueueMetricsService`
 * already writes to Redis (`queue-metrics:<queue>:<outcome>`, see
 * `common/queue-metrics.service.ts`) — this collector reads that existing
 * groundwork rather than re-instrumenting all 4 processors a second time.
 *
 * Registers its own `Queue` handles for the same 4 queue names already
 * used by `AiModule`/`CalendarModule`/`DealRadarModule`/`NotificationsModule`
 * — safe: multiple `Queue` client instances may point at the same named
 * BullMQ queue in Redis; only `Worker` instances must be singular per
 * queue, and this module creates no Worker.
 */
@Injectable()
export class QueueMetricsCollector implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueMetricsCollector.name);
  private timer?: NodeJS.Timeout;
  private readonly queues: Record<string, Queue>;

  constructor(
    @InjectQueue(AI_ACTIONS_QUEUE) aiQueue: Queue,
    @InjectQueue(REMINDERS_QUEUE) remindersQueue: Queue,
    @InjectQueue(PRICE_CHECK_QUEUE) priceCheckQueue: Queue,
    @InjectQueue(NOTIFICATIONS_QUEUE) notificationsQueue: Queue,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly metrics: MetricsService
  ) {
    this.queues = {
      [AI_ACTIONS_QUEUE]: aiQueue,
      [REMINDERS_QUEUE]: remindersQueue,
      [PRICE_CHECK_QUEUE]: priceCheckQueue,
      [NOTIFICATIONS_QUEUE]: notificationsQueue,
    };
  }

  onModuleInit(): void {
    this.timer = setInterval(() => void this.sample(), SAMPLE_INTERVAL_MS);
    this.timer.unref();
    void this.sample();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async sample(): Promise<void> {
    for (const [name, queue] of Object.entries(this.queues)) {
      try {
        const counts = await queue.getJobCounts("waiting", "active", "delayed", "failed");
        for (const [state, count] of Object.entries(counts)) {
          this.metrics.queueDepth.set({ queue: name, state }, count);
        }
      } catch (err) {
        // Best-effort — a Redis hiccup must never crash the app; §13.
        this.logger.warn(`Queue depth sample failed for "${name}": ${err instanceof Error ? err.message : String(err)}`);
      }

      for (const outcome of OUTCOMES) {
        try {
          const raw = await this.redis.get(`queue-metrics:${name}:${outcome}`);
          this.metrics.queueJobsProcessedTotal.set({ queue: name, outcome }, raw ? Number(raw) : 0);
        } catch {
          // Best-effort, same reasoning as above.
        }
      }
    }
  }
}
