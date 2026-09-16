import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { ConfigService } from "@nestjs/config";
import { Queue } from "bullmq";
import { Repository } from "typeorm";
import { AiSearchKeyword } from "../../database/entities/ai-search-keyword.entity";
import { AppConfig } from "../../config/configuration";
import { PRODUCT_KEYWORD_REFRESH_QUEUE, ProductKeywordRefreshJob } from "./product-keyword-refresh.constants";

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §D1). Mirrors
 * `PriceCheckScheduler`'s exact existing pattern: `OnModuleInit`/
 * `OnModuleDestroy`, `setInterval` + one immediate run at boot, a public
 * `runOnce()` any future cloud-cron trigger or manual Admin "làm mới ngay"
 * action could call directly. Explicitly NOT a cloud scheduler — no external
 * cron service, no distributed-lock coordination (this app only ever runs as
 * one local process); swapping this for a cloud cron trigger later only
 * means replacing this file's `setInterval` with an external caller of the
 * same `runOnce()` method.
 *
 * Unlike `PriceCheckScheduler` (which re-derives "which products need
 * checking" from watchlist/alert tables every tick), this scheduler's "due"
 * set is simply every currently-active keyword, re-enqueued every tick —
 * since the tick period already equals the refresh period, no separate
 * per-keyword "last enqueued at" bookkeeping is needed. Deterministic jobId
 * (`product-keyword-refresh-<keywordId>`) de-duplicates any overlapping
 * ticks, identical to `PriceCheckScheduler`'s own `price-check-<productId>`
 * convention.
 */
@Injectable()
export class ProductKeywordRefreshScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProductKeywordRefreshScheduler.name);
  private timer?: NodeJS.Timeout;
  private readonly intervalMs: number;

  constructor(
    @InjectQueue(PRODUCT_KEYWORD_REFRESH_QUEUE) private readonly queue: Queue<ProductKeywordRefreshJob>,
    @InjectRepository(AiSearchKeyword) private readonly keywords: Repository<AiSearchKeyword>,
    config: ConfigService<AppConfig, true>
  ) {
    this.intervalMs = config.get("productDiscovery", { infer: true }).refreshIntervalSeconds * 1000;
  }

  onModuleInit(): void {
    this.timer = setInterval(() => void this.runOnce(), this.intervalMs);
    this.timer.unref();
    void this.runOnce();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Public so a script, an Admin "làm mới ngay" action, or a future cloud scheduler trigger can call it directly without waiting for the interval. */
  async runOnce(): Promise<void> {
    try {
      const keywords = await this.keywords.find({ where: { isActive: true } });
      for (const k of keywords) {
        await this.queue.add(
          "refresh",
          { keywordId: k.id },
          { jobId: `product-keyword-refresh-${k.id}`, removeOnComplete: true, removeOnFail: 50 }
        );
      }
      this.logger.debug(`Enqueued product-keyword-refresh for ${keywords.length} keyword(s)`);
    } catch (err) {
      // Best-effort, same reasoning as every other periodic collector in
      // this codebase — a transient DB/Redis hiccup must never crash the app
      // or stop future ticks.
      this.logger.warn(`product-keyword-refresh scheduler tick failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
