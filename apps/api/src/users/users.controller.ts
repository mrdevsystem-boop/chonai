import { Body, Controller, Patch, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { RequestContext } from "../common/request-context";
import { UsersService } from "./users.service";
import { UpdateMeDto } from "./dto/update-me.dto";

/**
 * Approved endpoint (C3, IMPLEMENTATION_PLAN.md §16: "Profile: PATCH
 * /users/me (displayName, avatar only, C3)"). "Own-user" authorization is
 * structural, not a separate check: the target is always the JWT's own
 * `sub` (via @CurrentUser()) — there is no :id param, so there is nothing
 * to spoof (same pattern as the existing GET /auth/me).
 */
@Controller("users")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Patch("me")
  updateMe(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateMeDto, @Req() req: Request) {
    const ctx: RequestContext = { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
    return this.users.updateMe(user.userId, dto, ctx);
  }
}
