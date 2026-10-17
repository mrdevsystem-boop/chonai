import { CanActivate, ExecutionContext, Injectable, Logger } from "@nestjs/common";
import { Request } from "express";
import { RateLimitService } from "../common/rate-limit.service";
import { TooManyRequestsException } from "../common/exceptions/too-many-requests.exception";
import { HOT_PUBLIC_RATE_LIMIT, HOT_PUBLIC_RATE_WINDOW_SECONDS } from "./hot-products.constants";

/**
 * Feature: hot-products — IP-keyed rate limit for the unauthenticated
 * `/hot/*` endpoints (Tester finding: `?ids=` is uncached and hits Postgres
 * on every call). Reuses the generic Redis `RateLimitService` the auth flow
 * already uses. Fails OPEN if Redis is unavailable: a public showcase page
 * must not go down because the limiter did.
 *
 * `req.ip` is the socket peer unless Express `trust proxy` is configured.
 * Behind a reverse proxy in production, set `trust proxy` (or every visitor
 * shares the proxy's bucket) — see the cloud-deploy guide.
 */
@Injectable()
export class HotPublicRateLimitGuard implements CanActivate {
  private readonly logger = new Logger(HotPublicRateLimitGuard.name);

  constructor(private readonly rateLimit: RateLimitService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const ip = req.ip ?? req.socket?.remoteAddress ?? "unknown";
    try {
      const result = await this.rateLimit.checkAndIncrement(`hot:rl:${ip}`, HOT_PUBLIC_RATE_LIMIT, HOT_PUBLIC_RATE_WINDOW_SECONDS);
      if (!result.allowed) throw new TooManyRequestsException(result.retryAfterSeconds);
    } catch (err) {
      if (err instanceof TooManyRequestsException) throw err;
      this.logger.warn(`rate limiter unavailable, allowing request: ${err instanceof Error ? err.message : String(err)}`);
    }
    return true;
  }
}
