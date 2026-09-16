import { Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { AdminAuthGuard } from "./guards/admin-auth.guard";
import { RequireAdminRole } from "./decorators/require-admin-role.decorator";
import { CurrentAdmin, AuthenticatedAdmin } from "./decorators/current-admin.decorator";
import { AdminRole } from "../database/entities/admin-user.entity";
import { TaskStatus } from "../database/entities/task.entity";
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

  /**
   * Feature: admin-user-password-reset (ARCHITECTURE.md §B/§G). The one
   * narrow, explicit exception to this controller's read-only default —
   * method-level `@RequireAdminRole` overrides the controller-level
   * `PLATFORM_VIEWER` default (`admin-auth.guard.ts` reads roles off the
   * handler, not the class).
   */
  @Post("users/:id/trigger-password-reset")
  @RequireAdminRole(AdminRole.PLATFORM_SUPPORT)
  triggerPasswordReset(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.admin.triggerPasswordReset(this.ctx(admin, req), id);
  }

  @Get("families")
  listFamilies(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.admin.listFamilies(this.ctx(admin, req));
  }

  @Get("families/:id")
  getFamily(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.admin.getFamily(this.ctx(admin, req), id);
  }

  @Get("tasks")
  listTasks(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Req() req: Request,
    @Query("status") status?: TaskStatus,
    @Query("familyId") familyId?: string
  ) {
    return this.admin.listTasks(this.ctx(admin, req), { status, familyId });
  }

  @Get("tasks/:id")
  getTask(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.admin.getTask(this.ctx(admin, req), id);
  }

  @Get("calendar/events")
  listCalendarEvents(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.admin.listCalendarEvents(this.ctx(admin, req));
  }

  @Get("calendar/events/:id")
  getCalendarEvent(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.admin.getCalendarEvent(this.ctx(admin, req), id);
  }

  @Get("checklists")
  listChecklists(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.admin.listChecklists(this.ctx(admin, req));
  }

  @Get("checklists/:id")
  getChecklist(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.admin.getChecklist(this.ctx(admin, req), id);
  }

  @Get("shopping")
  listShoppingLists(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.admin.listShoppingLists(this.ctx(admin, req));
  }

  @Get("shopping/:id")
  getShoppingList(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.admin.getShoppingList(this.ctx(admin, req), id);
  }

  @Get("notifications")
  listNotifications(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.admin.listNotifications(this.ctx(admin, req));
  }

  @Get("notifications/:id")
  getNotification(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.admin.getNotification(this.ctx(admin, req), id);
  }

  @Get("audit-logs")
  listAuditLogs(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Req() req: Request,
    @Query("action") action?: string,
    @Query("resourceType") resourceType?: string,
    @Query("familyId") familyId?: string,
    @Query("limit") limit?: string
  ) {
    return this.admin.listAuditLogs(this.ctx(admin, req), {
      action,
      resourceType,
      familyId,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get("audit-logs/:id")
  getAuditLog(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.admin.getAuditLog(this.ctx(admin, req), id);
  }

  @Get("ai/actions")
  listAiActions(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.admin.listAiActions(this.ctx(admin, req));
  }

  @Get("ai/actions/:id")
  getAiAction(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id") id: string) {
    return this.admin.getAiAction(this.ctx(admin, req), id);
  }
}
