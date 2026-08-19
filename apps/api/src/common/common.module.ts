import { Global, Module } from "@nestjs/common";
import { RateLimitService } from "./rate-limit.service";
import { CacheService } from "./cache.service";
import { QueueMetricsService } from "./queue-metrics.service";
import { MutationRateLimitGuard } from "./guards/mutation-rate-limit.guard";

/**
 * Global home for the cross-cutting Redis-backed services every feature
 * module needs (rate limiting, read-caching) — previously `RateLimitService`
 * was a private provider of `AuthModule` (Slice 01, OTP-only usage). Slice 03
 * extends both services to families/tasks/calendar/checklists/shopping, so
 * they're centralized here instead of re-declaring/re-exporting them from
 * every feature module individually.
 */
@Global()
@Module({
  providers: [RateLimitService, CacheService, QueueMetricsService, MutationRateLimitGuard],
  exports: [RateLimitService, CacheService, QueueMetricsService, MutationRateLimitGuard],
})
export class CommonModule {}
