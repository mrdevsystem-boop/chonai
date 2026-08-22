import { Global, Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { AI_ACTIONS_QUEUE } from "../ai/queue/ai-actions.constants";
import { REMINDERS_QUEUE } from "../calendar/queue/reminders.constants";
import { PRICE_CHECK_QUEUE } from "../deal-radar/queue/price-check.constants";
import { NOTIFICATIONS_QUEUE } from "../notifications/queue/notifications.constants";
import { MetricsService } from "./metrics.service";
import { MetricsLoggingInterceptor } from "./metrics-logging.interceptor";
import { QueueMetricsCollector } from "./queue-metrics.collector";
import { DbCacheHealthCollector } from "./db-cache-health.collector";
import { MetricsController } from "./metrics.controller";
import { HealthController } from "./health.controller";

/**
 * Slice 09 Owner Decision 2 — real application-side observability
 * instrumentation, Prometheus-compatible, no cloud/production monitoring
 * platform required or built. `@Global()` so `MetricsService` can be
 * injected from `CacheService` (Common) and `AiService` (AI) without
 * either module importing this one explicitly — same pattern as
 * `RedisModule`/`AuditModule`.
 */
@Global()
@Module({
  imports: [
    BullModule.registerQueue(
      { name: AI_ACTIONS_QUEUE },
      { name: REMINDERS_QUEUE },
      { name: PRICE_CHECK_QUEUE },
      { name: NOTIFICATIONS_QUEUE }
    ),
  ],
  controllers: [MetricsController, HealthController],
  providers: [MetricsService, MetricsLoggingInterceptor, QueueMetricsCollector, DbCacheHealthCollector],
  exports: [MetricsService, MetricsLoggingInterceptor, DbCacheHealthCollector],
})
export class ObservabilityModule {}
