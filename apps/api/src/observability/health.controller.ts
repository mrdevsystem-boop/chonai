import { Controller, Get, HttpCode, ServiceUnavailableException } from "@nestjs/common";
import { DbCacheHealthCollector } from "./db-cache-health.collector";

/**
 * Slice 09 Owner Decision 2: "health/readiness signals" — also outside the
 * `/api/v1` prefix (excluded in `main.ts`), same convention as `/metrics`.
 * `/health` = liveness (process is up and can execute JS — no dependency
 * check, matches the usual "restart the container if this fails" contract).
 * `/health/ready` = readiness (can the app actually serve traffic — both
 * Postgres and Redis reachable, per the last `DbCacheHealthCollector`
 * probe, sampled every 15s rather than probed live on every readiness
 * check to avoid turning a health endpoint into extra DB/Redis load).
 */
@Controller("health")
export class HealthController {
  constructor(private readonly dbCacheHealth: DbCacheHealthCollector) {}

  @Get()
  @HttpCode(200)
  liveness() {
    return { status: "ok" };
  }

  @Get("ready")
  @HttpCode(200)
  readiness() {
    const dbUp = this.dbCacheHealth.isDbUp();
    const redisUp = this.dbCacheHealth.isRedisUp();
    if (!dbUp || !redisUp) {
      throw new ServiceUnavailableException({ message: `not ready (db=${dbUp}, redis=${redisUp})` });
    }
    return { status: "ready", db: dbUp, redis: redisUp };
  }
}
