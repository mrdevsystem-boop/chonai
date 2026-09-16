import { Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { InvitationsService } from "./invitations.service";

/**
 * accept-invitation feature — ARCHITECTURE.md Revision 4 §E's exact 4
 * routes. Guards applied at controller level, mirroring
 * `FamiliesController`'s own convention: `MutationRateLimitGuard` already
 * no-ops on GET (see the guard's own doc comment), so this is equivalent to
 * the contract's "JwtAuthGuard only" for the two GET routes while still
 * rate-limiting the two POST routes.
 *
 * **Route-ordering (named risk, IMPLEMENTATION_PLAN.md W2-5): `mine` MUST
 * stay declared before `:token` in this class.** NestJS matches routes in
 * declaration order; if `:token` were declared first, `GET /invitations/mine`
 * would match it with `token = "mine"` and `getMine` would never run.
 */
@Controller("invitations")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get("mine")
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.invitations.getMine(user.userId);
  }

  @Get(":token")
  preview(@Param("token") token: string) {
    return this.invitations.preview(token);
  }

  @Post(":token/accept")
  accept(@Param("token") token: string, @CurrentUser() user: AuthenticatedUser) {
    return this.invitations.accept(token, user.userId);
  }

  @Post(":token/decline")
  decline(@Param("token") token: string, @CurrentUser() user: AuthenticatedUser) {
    return this.invitations.decline(token, user.userId);
  }
}
