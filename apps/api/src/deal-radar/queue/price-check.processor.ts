import { OnWorkerEvent, Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Job } from "bullmq";
import { Repository } from "typeorm";
import { DealWatchlistItem, DealWatchlistStatus } from "../../database/entities/deal-watchlist-item.entity";
import { PriceAlert, PriceAlertStatus, PriceAlertType } from "../../database/entities/price-alert.entity";
import { PriceHistoryPoint } from "../../database/entities/price-history-point.entity";
import { NotificationType } from "../../database/entities/notification.entity";
import { NotificationsService } from "../../notifications/notifications.service";
import { QueueMetricsService } from "../../common/queue-metrics.service";
import { CacheService } from "../../common/cache.service";
import { PRICE_CHECK_QUEUE, PriceCheckJob } from "./price-check.constants";

/**
 * Consumer for the `price-check` queue (CHONAI_API_DB_CONTRACT.md §2 /
 * IMPLEMENTATION_PLAN.md Slice 06, Owner-approved): evaluates active
 * watchlist items and price alerts for one product against whatever is
 * already in `price_history_points` — including seed data. Never fetches
 * a real external price (that is `PriceIngestionPort`'s boundary, and
 * `price-ingest` itself is explicitly BLOCKED — this processor only reads
 * what's already in Postgres). Delivery is handed off to the existing
 * `notifications` queue, same pattern as `RemindersProcessor`.
 *
 * Documented simplification (no canonical doc specifies exact trigger
 * math beyond the alert *types'* existence, or digest-batching/quiet-hours
 * mechanics): `target_reached` triggers at price <= target;
 * `price_drop_amount` triggers when the drop from this product's
 * historical high is >= the target amount; `price_increase` triggers on
 * any rise versus the immediately-preceding observation. `frequency`
 * (daily/weekly digest) and `quiet_hours` are stored but not enforced —
 * every trigger delivers immediately. See SLICE_06_IMPLEMENTATION_REPORT.md.
 */
@Processor(PRICE_CHECK_QUEUE)
export class PriceCheckProcessor extends WorkerHost {
  private readonly logger = new Logger(PriceCheckProcessor.name);

  constructor(
    @InjectRepository(DealWatchlistItem) private readonly watchlist: Repository<DealWatchlistItem>,
    @InjectRepository(PriceAlert) private readonly alerts: Repository<PriceAlert>,
    @InjectRepository(PriceHistoryPoint) private readonly priceHistory: Repository<PriceHistoryPoint>,
    private readonly notifications: NotificationsService,
    private readonly metrics: QueueMetricsService,
    private readonly cache: CacheService
  ) {
    super();
  }

  async process(job: Job<PriceCheckJob>): Promise<void> {
    const { productId } = job.data;
    const points = await this.priceHistory.find({ where: { productId }, order: { observedAt: "ASC" } });
    if (points.length === 0) {
      this.logger.debug(`No price history for product ${productId} — nothing to check`);
      return;
    }
    const latest = points[points.length - 1];
    const currentPrice = Number(latest.price);
    const previousPrice = points.length > 1 ? Number(points[points.length - 2].price) : null;
    const highestPrice = Math.max(...points.map((p) => Number(p.price)));

    await this.checkWatchlist(productId, currentPrice, latest.observedAt);
    await this.checkAlerts(productId, currentPrice, previousPrice, highestPrice, latest.observedAt);
  }

  private async checkWatchlist(productId: string, currentPrice: number, observedAt: Date): Promise<void> {
    const items = await this.watchlist.find({ where: { productId, status: DealWatchlistStatus.WATCHING } });
    for (const item of items) {
      if (item.targetPrice === null) continue;
      const target = Number(item.targetPrice);
      const tolerance = item.targetTolerance !== null ? Number(item.targetTolerance) : 0;
      if (currentPrice <= target + tolerance) {
        item.status = DealWatchlistStatus.TARGET_REACHED;
        await this.watchlist.save(item);
        // Real bug found in live E2E verification: this direct DB write
        // bypasses DealRadarService, so the read-cache DealRadarService
        // populates (`deal-radar:watchlist:<userId>`) must be invalidated
        // here too — otherwise GET /deal-radar/watchlist keeps serving a
        // stale "watching" row for the rest of the cache TTL after a real
        // trigger. Same key convention as DealRadarService.watchlistKey().
        await this.cache.invalidate(`deal-radar:watchlist:${item.userId}`);
        await this.notifications.enqueue({
          dedupeKey: `price-check:watchlist:${item.id}:${observedAt.toISOString()}`,
          userId: item.userId,
          familyId: null,
          type: NotificationType.PRICE_ALERT_TRIGGERED,
          title: "Đã đạt giá mục tiêu",
        });
      }
    }
  }

  private async checkAlerts(productId: string, currentPrice: number, previousPrice: number | null, highestPrice: number, observedAt: Date): Promise<void> {
    const activeAlerts = await this.alerts.find({ where: { productId, status: PriceAlertStatus.ACTIVE } });
    for (const alert of activeAlerts) {
      const triggered = this.isTriggered(alert, currentPrice, previousPrice, highestPrice);
      if (!triggered) continue;
      alert.status = PriceAlertStatus.TRIGGERED;
      await this.alerts.save(alert);
      await this.notifications.enqueue({
        dedupeKey: `price-alert:${alert.id}:${observedAt.toISOString()}`,
        userId: alert.userId,
        familyId: null,
        type: NotificationType.PRICE_ALERT_TRIGGERED,
        title: "Cảnh báo giá đã kích hoạt",
      });
    }
  }

  private isTriggered(alert: PriceAlert, currentPrice: number, previousPrice: number | null, highestPrice: number): boolean {
    const target = alert.targetPrice !== null ? Number(alert.targetPrice) : null;
    switch (alert.alertType) {
      case PriceAlertType.TARGET_REACHED:
        return target !== null && currentPrice <= target;
      case PriceAlertType.PRICE_DROP_AMOUNT:
        return target !== null && highestPrice - currentPrice >= target;
      case PriceAlertType.PRICE_INCREASE:
        return previousPrice !== null && currentPrice > previousPrice;
      default:
        return false;
    }
  }

  @OnWorkerEvent("completed")
  onCompleted(): void {
    void this.metrics.increment(PRICE_CHECK_QUEUE, "completed");
  }

  @OnWorkerEvent("failed")
  onFailed(job: Job<PriceCheckJob> | undefined, error: Error): void {
    const willRetry = job ? job.attemptsMade < (job.opts.attempts ?? 1) : false;
    void this.metrics.increment(PRICE_CHECK_QUEUE, willRetry ? "retried" : "failed");
    this.logger.error(`Job ${job?.id} failed (attempt ${job?.attemptsMade}/${job?.opts.attempts}): ${error.message}`);
  }
}
