import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { AdminAuthGuard } from "../admin/guards/admin-auth.guard";
import { RequireAdminRole } from "../admin/decorators/require-admin-role.decorator";
import { CurrentAdmin, AuthenticatedAdmin } from "../admin/decorators/current-admin.decorator";
import { AdminRole } from "../database/entities/admin-user.entity";
import { ProductDiscoveryService, ProductKeywordRequestContext } from "./product-discovery.service";
import { CreateProductKeywordDto } from "./dto/create-product-keyword.dto";
import { UpdateProductKeywordDto } from "./dto/update-product-keyword.dto";
import { ApproveTrendingCandidateDto } from "./dto/approve-trending-candidate.dto";
import { TrendingKeywordCandidateStatus } from "../database/entities/trending-keyword-candidate.entity";

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §A/§E1). Controller-level
 * minimum `PLATFORM_VIEWER` (read stays viewer-visible), method-level
 * `PLATFORM_ADMIN` override on every mutating route — a deliberate departure
 * from the (reverted) admin-ai-prompts feature's controller-wide
 * `PLATFORM_ADMIN`, because this feature's own USE_CASES.md §7 explicitly
 * asks for `PLATFORM_VIEWER`/`PLATFORM_SUPPORT` to retain read-only
 * visibility into the keyword list and resolution status. Relies on
 * `AdminAuthGuard.canActivate`'s `reflector.getAllAndOverride(ADMIN_ROLES_KEY,
 * [handler, class])` — handler-level metadata wins when present, exactly the
 * same mechanism `AdminController.triggerPasswordReset` already proves works
 * live in this codebase.
 */
@Controller("admin/product-keywords")
@UseGuards(AdminAuthGuard)
@RequireAdminRole(AdminRole.PLATFORM_VIEWER)
export class AdminProductKeywordsController {
  constructor(private readonly service: ProductDiscoveryService) {}

  private ctx(admin: AuthenticatedAdmin, req: Request): ProductKeywordRequestContext {
    return {
      adminUserId: admin.adminUserId,
      requestId: req.requestId,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"] as string,
    };
  }

  @Get()
  list(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.service.list(this.ctx(admin, req));
  }

  @Post()
  @RequireAdminRole(AdminRole.PLATFORM_ADMIN)
  create(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Body() dto: CreateProductKeywordDto) {
    return this.service.create(dto, this.ctx(admin, req));
  }

  @Patch(":id")
  @RequireAdminRole(AdminRole.PLATFORM_ADMIN)
  update(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string, @Body() dto: UpdateProductKeywordDto) {
    return this.service.update(id, dto, this.ctx(admin, req));
  }

  @Patch(":id/toggle")
  @RequireAdminRole(AdminRole.PLATFORM_ADMIN)
  toggle(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.service.toggle(id, this.ctx(admin, req));
  }

  @Delete(":id")
  @RequireAdminRole(AdminRole.PLATFORM_ADMIN)
  async remove(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    await this.service.delete(id, this.ctx(admin, req));
    return { deleted: true };
  }

  /**
   * Feature: trending-keywords (ARCHITECTURE.md Decision 3). Same
   * controller-level `PLATFORM_VIEWER` minimum as the manual-keyword list
   * above — read stays viewer-visible; `?status=` defaults to PENDING (the
   * only status the Admin review screen actually needs to act on) but any
   * enum value works so the screen can also show decided history later.
   */
  @Get("trending-candidates")
  listTrendingCandidates(@Query("status") status?: string) {
    const parsed = status && Object.values(TrendingKeywordCandidateStatus).includes(status as TrendingKeywordCandidateStatus) ? (status as TrendingKeywordCandidateStatus) : TrendingKeywordCandidateStatus.PENDING;
    return this.service.listTrendingCandidates(parsed);
  }

  @Post("trending-candidates/:id/approve")
  @RequireAdminRole(AdminRole.PLATFORM_ADMIN)
  approveTrendingCandidate(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string, @Body() dto: ApproveTrendingCandidateDto) {
    return this.service.approveTrendingCandidate(id, dto, this.ctx(admin, req));
  }

  @Post("trending-candidates/:id/reject")
  @RequireAdminRole(AdminRole.PLATFORM_ADMIN)
  rejectTrendingCandidate(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.service.rejectTrendingCandidate(id, this.ctx(admin, req));
  }
}
