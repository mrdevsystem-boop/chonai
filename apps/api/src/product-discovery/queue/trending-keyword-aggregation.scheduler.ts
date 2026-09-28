import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { ConfigService } from "@nestjs/config";
import { Repository } from "typeorm";
import { AiSearchKeyword } from "../../database/entities/ai-search-keyword.entity";
import { ProductSearchQuery } from "../../database/entities/product-search-query.entity";
import { TrendingKeywordCandidate, TrendingKeywordCandidateStatus } from "../../database/entities/trending-keyword-candidate.entity";
import { AppConfig } from "../../config/configuration";
import { normalize } from "../providers/accesstrade.provider";

interface AggregatedQueryRow {
  queryNormalized: string;
  searchCount: string | number;
  text: string | null;
}

/**
 * Feature: trending-keywords (docs/features/trending-keywords/ARCHITECTURE.md
 * Decision 2). Mirrors `DbCacheHealthCollector`'s INLINE pattern
 * (`OnModuleInit`/`OnModuleDestroy` + `setInterval`, one immediate run at
 * boot, no BullMQ queue/processor split) rather than
 * `ProductKeywordRefreshScheduler`'s producer/processor split — this job has
 * no per-item work that benefits from independent job isolation/retry (one
 * keyword's Accesstrade call failing must not affect another's, which is
 * exactly what that split buys); this job is a single aggregation query
 * followed by a bounded batch of inserts, one atomic unit of work per tick,
 * same shape as `DbCacheHealthCollector.sample()`.
 *
 * Never touches `ai_search_keywords` directly (Owner's explicit decision: no
 * auto-guessed campaign, ever) — only ever writes to
 * `trending_keyword_candidates`, PENDING. Turning a candidate into a real
 * keyword happens exclusively via `ProductDiscoveryService.approveTrendingCandidate`
 * (an Admin action), never here.
 *
 * Explicitly NOT a cloud scheduler — same local-only reasoning as every
 * other `setInterval`-based collector in this codebase; `runOnce()` is public
 * so a script, an Admin "tính lại ngay" action, or a future cloud scheduler
 * trigger can call it directly without waiting for the interval (this is
 * also how this feature's own verification/tests exercise it without
 * waiting hours for a real tick).
 */
@Injectable()
export class TrendingKeywordAggregationScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TrendingKeywordAggregationScheduler.name);
  private timer?: NodeJS.Timeout;
  private readonly intervalMs: number;

  constructor(
    @InjectRepository(ProductSearchQuery) private readonly searchQueries: Repository<ProductSearchQuery>,
    @InjectRepository(TrendingKeywordCandidate) private readonly trendingCandidates: Repository<TrendingKeywordCandidate>,
    @InjectRepository(AiSearchKeyword) private readonly keywords: Repository<AiSearchKeyword>,
    private readonly config: ConfigService<AppConfig, true>
  ) {
    this.intervalMs = config.get("productDiscovery", { infer: true }).trendingAggregationIntervalSeconds * 1000;
  }

  onModuleInit(): void {
    this.timer = setInterval(() => void this.runOnce(), this.intervalMs);
    this.timer.unref();
    void this.runOnce();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Public so a script, an Admin manual trigger, or a test can call it directly without waiting for the interval. */
  async runOnce(): Promise<void> {
    try {
      const { trendingWindowDays, trendingMinSearchCount, trendingTopN } = this.config.get("productDiscovery", { infer: true });
      const windowStart = new Date(Date.now() - trendingWindowDays * 24 * 60 * 60 * 1000);

      const rows = await this.aggregateTopQueries(windowStart, trendingMinSearchCount, trendingTopN);
      if (rows.length === 0) {
        this.logger.debug("trending-keyword-aggregation tick: no query group crosses the min-count floor");
        return;
      }

      const existingKeywordNormalized = await this.loadExistingKeywordNormalizedTexts();
      const existingCandidateNormalized = await this.loadExistingCandidateNormalizedTexts();

      let inserted = 0;
      for (const row of rows) {
        if (existingKeywordNormalized.has(row.queryNormalized) || existingCandidateNormalized.has(row.queryNormalized)) continue;

        const now = new Date();
        try {
          await this.trendingCandidates.save(
            this.trendingCandidates.create({
              text: row.text ?? row.queryNormalized,
              normalizedText: row.queryNormalized,
              searchCount: Number(row.searchCount),
              status: TrendingKeywordCandidateStatus.PENDING,
              firstSeenAt: now,
              lastComputedAt: now,
              decidedByAdminId: null,
              decidedAt: null,
              createdAiSearchKeywordId: null,
            })
          );
          // Prevents a duplicate insert attempt within the same tick if the
          // aggregation query ever returned the same normalized text twice.
          existingCandidateNormalized.add(row.queryNormalized);
          inserted++;
        } catch (err) {
          // Decision 2 step 2: the unique `normalized_text` constraint is the
          // real guarantee here — a race (another process/tick) tripping it
          // is expected, not a bug. Skip this one term, never crash the job.
          this.logger.debug(`Skipped trending candidate "${row.queryNormalized}" (likely already exists): ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      this.logger.debug(`trending-keyword-aggregation tick: considered ${rows.length} group(s), inserted ${inserted} new candidate(s)`);
    } catch (err) {
      // Best-effort, same reasoning as every other periodic collector in
      // this codebase — a transient DB hiccup must never crash the app or
      // stop future ticks.
      this.logger.warn(`trending-keyword-aggregation scheduler tick failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * One rolling-window, grouped-and-counted query, capped at `trendingTopN`,
   * floored at `trendingMinSearchCount` — Decision 2 steps 1/3. `text` is the
   * most-frequent raw `query_text` within that same normalized group (ties
   * broken by most-recent), so the candidate's display text is real user
   * input, never CHỌNAI-generated.
   */
  private async aggregateTopQueries(windowStart: Date, minSearchCount: number, topN: number): Promise<AggregatedQueryRow[]> {
    return this.searchQueries.query(
      `
      SELECT
        q1.query_normalized AS "queryNormalized",
        COUNT(*)::int AS "searchCount",
        (
          SELECT q2.query_text
          FROM product_search_queries q2
          WHERE q2.query_normalized = q1.query_normalized AND q2.created_at >= $1
          GROUP BY q2.query_text
          ORDER BY COUNT(*) DESC, MAX(q2.created_at) DESC
          LIMIT 1
        ) AS "text"
      FROM product_search_queries q1
      WHERE q1.created_at >= $1
      GROUP BY q1.query_normalized
      HAVING COUNT(*) >= $2
      ORDER BY COUNT(*) DESC
      LIMIT $3
      `,
      [windowStart, minSearchCount, topN]
    );
  }

  /**
   * Decision 2 step 2: "does NOT already exist in ai_search_keywords (any
   * campaign, active or not)". Bounded read (every keyword, same cost class
   * `ProductDiscoveryService.searchCachedProducts` already accepts for its
   * own local scan) — compares on `normalize()`'d text so an Admin-typed
   * "Táo" and a user search "táo" are treated as the same term.
   */
  private async loadExistingKeywordNormalizedTexts(): Promise<Set<string>> {
    const keywords = await this.keywords.find();
    return new Set(keywords.map((k) => normalize(k.text)));
  }

  /** Decision 2 step 2: PENDING or APPROVED candidates block re-insertion (REJECTED does not — see `TrendingKeywordCandidate`'s own doc comment on why that's still safe: the unique index blocks it anyway). */
  private async loadExistingCandidateNormalizedTexts(): Promise<Set<string>> {
    const candidates = await this.trendingCandidates.find({
      where: [{ status: TrendingKeywordCandidateStatus.PENDING }, { status: TrendingKeywordCandidateStatus.APPROVED }],
    });
    return new Set(candidates.map((c) => c.normalizedText));
  }
}
