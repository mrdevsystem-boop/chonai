import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Request } from "express";
import { AppConfig } from "../../config/configuration";
import { AuthenticatedUser } from "../../auth/decorators/current-user.decorator";
import { RateLimitService } from "../rate-limit.service";
import { TooManyRequestsException } from "../exceptions/too-many-requests.exception";

/**
 * IMPLEMENTATION_PLAN.md Slice 03: "add rate-limiting on mutating endpoints"
 * — no per-endpoint threshold specified anywhere, so this applies ONE
 * documented technical default (`AppConfig.mutationRateLimit`) uniformly to
 * every non-GET route, keyed per authenticated user, reusing the same
 * `RateLimitService` (fixed-window INCR/TTL on Redis) already proven in
 * Slice 01/02's OTP rate limiting — no new infrastructure.
 *
 * Applied once at controller level (families/tasks/calendar/checklists/
 * shopping) alongside the existing auth guards, rather than decorating each
 * of the 26 mutating routes individually — `canActivate` no-ops on GET so
 * read traffic is never limited by this guard.
 *
 * Must run AFTER JwtAuthGuard (NestJS runs guards in the order listed in
 * `@UseGuards`) so `req.user` is already populated.
 */
@Injectable()
export class MutationRateLimitGuard implements CanActivate {
  constructor(
    private readonly rateLimit: RateLimitService,
    private readonly config: ConfigService<AppConfig, true>
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    if (req.method === "GET") return true;

    const userId = req.user?.userId;
    if (!userId) return true; // no authenticated user yet — auth guard will reject separately

    const limits = this.config.get("mutationRateLimit", { infer: true });
    const result = await this.rateLimit.checkAndIncrement(`mutation-rate:${userId}`, limits.limit, limits.windowSeconds);
    if (!result.allowed) {
      throw new TooManyRequestsException(result.retryAfterSeconds);
    }
    return true;
  }
}
