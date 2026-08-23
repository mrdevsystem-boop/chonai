import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { ConfigService } from "@nestjs/config";
import { Queue } from "bullmq";
import { Repository } from "typeorm";
import { DealWatchlistItem, DealWatchlistStatus } from "../../database/entities/deal-watchlist-item.entity";
import { PriceAlert, PriceAlertStatus } from "../../database/entities/price-alert.entity";
import { AppConfig } from "../../config/configuration";
import { PRICE_CHECK_QUEUE, PriceCheckJob } from "./price-check.constants";

/**
 * Local Product Completion Phase (2026-08-22): the `price-check` queue and
 * its processor have existed since Slice 06, fully functional, but nothing
 * anywhere in the codebase ever called `.add()` on it — confirmed by
 * `LOCAL_PRODUCT_COMPLETION_READINESS_REPORT.md` §7/§8 via a direct grep for
 * every producer call site. Deal Radar's core "alert me when the price
 * drops" promise could never fire on its own in a running instance.
 *
 * This is a deliberately simple, local-only producer: on an interval (plus
 * once immediately at boot, so a fresh start already demonstrates it),
 * enqueue one `price-check` job per distinct product that has an active
 * watchlist item or an active price alert. Job `jobId` is deterministic
 * (`price-check-<productId>`) so BullMQ naturally de-duplicates overlapping
 * runs for the same product rather than piling up redundant jobs.
 *
 * Explicitly NOT a cloud scheduler — no external cron service, no
 * distributed-lock coordination across multiple instances (this app only
 * ever runs as one local process). The Owner's own instruction was "ưu
 * tiên cơ chế đơn giản, rõ ràng và dễ chuyển sang cloud sau này" (prefer
 * something simple, clear, and easy to move to a cloud scheduler later):
 * swapping this for e.g. a cloud cron trigger later only means replacing
 * this one file's `setInterval` with an external caller of the same
 * `runOnce()` method — the enqueue logic itself doesn't change.
 */
@Injectable()
export class PriceCheckScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PriceCheckScheduler.name);
  private timer?: NodeJS.Timeout;
  private readonly intervalMs: number;

  constructor(
    @InjectQueue(PRICE_CHECK_QUEUE) private readonly queue: Queue<PriceCheckJob>,
    @InjectRepository(DealWatchlistItem) private readonly watchlist: Repository<DealWatchlistItem>,
    @InjectRepository(PriceAlert) private readonly alerts: Repository<PriceAlert>,
    config: ConfigService<AppConfig, true>
  ) {
    this.intervalMs = config.get("dealRadar", { infer: true }).priceCheckIntervalSeconds * 1000;
  }

  onModuleInit(): void {
    this.timer = setInterval(() => void this.runOnce(), this.intervalMs);
    this.timer.unref();
    void this.runOnce();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Public so a script or a future scheduler trigger can call it directly without waiting for the interval. */
  async runOnce(): Promise<void> {
    try {
      const watchedProductIds = await this.watchlist
        .createQueryBuilder("w")
        .select("DISTINCT w.productId", "productId")
        .where("w.status = :status", { status: DealWatchlistStatus.WATCHING })
        .getRawMany<{ productId: string }>();
      const alertedProductIds = await this.alerts
        .createQueryBuilder("a")
        .select("DISTINCT a.productId", "productId")
        .where("a.status = :status", { status: PriceAlertStatus.ACTIVE })
        .getRawMany<{ productId: string }>();

      const productIds = new Set([...watchedProductIds.map((r) => r.productId), ...alertedProductIds.map((r) => r.productId)]);
      if (productIds.size === 0) return;

      for (const productId of productIds) {
        await this.queue.add("check", { productId }, { jobId: `price-check-${productId}`, removeOnComplete: true, removeOnFail: 50 });
      }
      this.logger.debug(`Enqueued price-check for ${productIds.size} product(s)`);
    } catch (err) {
      // Best-effort, same reasoning as every other periodic collector in
      // this codebase (§13) — a transient DB/Redis hiccup must never crash
      // the app or stop future ticks.
      this.logger.warn(`price-check scheduler tick failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
