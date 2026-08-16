import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";
import { AppConfig } from "../config/configuration";

export const REDIS_CLIENT = "REDIS_CLIENT";

/**
 * Single shared ioredis client. Confirmed uses only (IMPLEMENTATION_PLAN.md §13):
 * cache, rate limiting, distributed locks, BullMQ backing store, ephemeral
 * session/OTP state. Every key written through RedisService.setWithTtl carries
 * a TTL — no exceptions.
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const redis = config.get("redis", { infer: true });
        return new Redis({ host: redis.host, port: redis.port, maxRetriesPerRequest: null });
      },
      inject: [ConfigService],
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
