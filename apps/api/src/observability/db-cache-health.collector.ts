import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import Redis from "ioredis";
import { REDIS_CLIENT } from "../redis/redis.module";
import { MetricsService } from "./metrics.service";

const SAMPLE_INTERVAL_MS = 15_000;

/**
 * Slice 09 Owner Decision 2: "relevant DB/cache metrics" + the data source
 * for `GET /health/ready`. Both probes are best-effort and independent —
 * a Postgres outage must not prevent the Redis gauge from updating, and
 * vice versa.
 */
@Injectable()
export class DbCacheHealthCollector implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DbCacheHealthCollector.name);
  private timer?: NodeJS.Timeout;

  private lastDbUp = false;
  private lastRedisUp = false;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly metrics: MetricsService
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.sample(), SAMPLE_INTERVAL_MS);
    this.timer.unref();
    void this.sample();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  isDbUp(): boolean {
    return this.lastDbUp;
  }

  isRedisUp(): boolean {
    return this.lastRedisUp;
  }

  private async sample(): Promise<void> {
    try {
      const rows = await this.dataSource.query<{ count: string }[]>(
        "SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()"
      );
      this.metrics.dbActiveConnections.set(Number(rows[0]?.count ?? 0));
      this.metrics.dbUp.set(1);
      this.lastDbUp = true;
    } catch (err) {
      this.metrics.dbUp.set(0);
      this.lastDbUp = false;
      this.logger.warn(`DB health probe failed: ${err instanceof Error ? err.message : String(err)}`);
    }

    try {
      await this.redis.ping();
      this.metrics.redisUp.set(1);
      this.lastRedisUp = true;
    } catch (err) {
      this.metrics.redisUp.set(0);
      this.lastRedisUp = false;
      this.logger.warn(`Redis health probe failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
