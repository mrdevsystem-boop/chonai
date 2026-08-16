import { Controller, Get, Param, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { AdminAuthGuard } from "./guards/admin-auth.guard";
import { RequireAdminRole } from "./decorators/require-admin-role.decorator";
import { CurrentAdmin, AuthenticatedAdmin } from "./decorators/current-admin.decorator";
import { AdminRole } from "../database/entities/admin-user.entity";
import { AdminService, AdminRequestContext } from "./admin.service";

/** Approved namespace — C15: /api/v1/admin/*, GET-only, min PLATFORM_VIEWER. */
@Controller("admin")
@UseGuards(AdminAuthGuard)
@RequireAdminRole(AdminRole.PLATFORM_VIEWER)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  private ctx(admin: AuthenticatedAdmin, req: Request): AdminRequestContext {
    return {
      adminUserId: admin.adminUserId,
      requestId: req.requestId,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"] as string,
    };
  }

  @Get("dashboard/summary")
  dashboardSummary(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.admin.dashboardSummary(this.ctx(admin, req));
  }

  @Get("users")
  listUsers(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.admin.listUsers(this.ctx(admin, req));
  }

  @Get("users/:id")
  getUser(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.admin.getUser(this.ctx(admin, req), id);
  }

  @Get("families")
  listFamilies(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.admin.listFamilies(this.ctx(admin, req));
  }

  @Get("families/:id")
  getFamily(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.admin.getFamily(this.ctx(admin, req), id);
  }
}
