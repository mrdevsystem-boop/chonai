import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { RequestContext } from "../common/request-context";
import { BusinessSolutionCategory } from "../database/entities/business-solution.entity";
import { BusinessService } from "./business.service";
import { CreateLeadDto } from "./dto/create-lead.dto";
import { CompareSolutionsDto } from "./dto/compare-solutions.dto";

/**
 * CHONAI_API_DB_CONTRACT.md §3 (BUSINESS) — GET /business/leads/me is owner-only, structural (own JWT sub).
 *
 * Guards were previously applied once at controller level. Owner-approved exception
 * (product-review-guest-hot-content/REVIEW.md, recommendation #2): `GET /business/solutions`
 * is a read-only, non-user-specific listing of the static/seeded solutions catalog and is now
 * public. Every other route keeps the exact same guards, moved to per-method decorators so
 * that carve-out doesn't loosen anything else.
 */
@Controller("business")
export class BusinessController {
  constructor(private readonly business: BusinessService) {}

  private ctx(user: AuthenticatedUser, req: Request): RequestContext {
    return { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
  }

  /** Public: read-only, admin-curated/seeded catalog, no auth/user-specific data involved. */
  @Get("solutions")
  listSolutions(@Query("category") category?: BusinessSolutionCategory, @Query("sort") sort?: "newest" | "ai_fit_score") {
    return this.business.listSolutions({ category, sort });
  }

  @UseGuards(JwtAuthGuard, MutationRateLimitGuard)
  @Get("solutions/:id")
  getSolutionById(@Param("id") id: string) {
    return this.business.getSolutionById(id);
  }

  @UseGuards(JwtAuthGuard, MutationRateLimitGuard)
  @Post("solutions/compare")
  compareSolutions(@Body() dto: CompareSolutionsDto) {
    return this.business.compareSolutions(dto.solutionIds);
  }

  @UseGuards(JwtAuthGuard, MutationRateLimitGuard)
  @Post("leads")
  createLead(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateLeadDto, @Req() req: Request) {
    return this.business.createLead(user.userId, dto, this.ctx(user, req));
  }

  @UseGuards(JwtAuthGuard, MutationRateLimitGuard)
  @Get("leads/me")
  listMyLeads(@CurrentUser() user: AuthenticatedUser) {
    return this.business.listMyLeads(user.userId);
  }
}
