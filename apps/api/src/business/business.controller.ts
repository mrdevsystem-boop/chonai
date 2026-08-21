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

/** CHONAI_API_DB_CONTRACT.md §3 (BUSINESS) — GET /business/leads/me is owner-only, structural (own JWT sub). */
@Controller("business")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class BusinessController {
  constructor(private readonly business: BusinessService) {}

  private ctx(user: AuthenticatedUser, req: Request): RequestContext {
    return { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
  }

  @Get("solutions")
  listSolutions(@Query("category") category?: BusinessSolutionCategory, @Query("sort") sort?: "newest" | "ai_fit_score") {
    return this.business.listSolutions({ category, sort });
  }

  @Get("solutions/:id")
  getSolutionById(@Param("id") id: string) {
    return this.business.getSolutionById(id);
  }

  @Post("solutions/compare")
  compareSolutions(@Body() dto: CompareSolutionsDto) {
    return this.business.compareSolutions(dto.solutionIds);
  }

  @Post("leads")
  createLead(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateLeadDto, @Req() req: Request) {
    return this.business.createLead(user.userId, dto, this.ctx(user, req));
  }

  @Get("leads/me")
  listMyLeads(@CurrentUser() user: AuthenticatedUser) {
    return this.business.listMyLeads(user.userId);
  }
}
