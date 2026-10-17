import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { AdminAuthGuard } from "../admin/guards/admin-auth.guard";
import { RequireAdminRole } from "../admin/decorators/require-admin-role.decorator";
import { AuthenticatedAdmin, CurrentAdmin } from "../admin/decorators/current-admin.decorator";
import { AdminRole } from "../database/entities/admin-user.entity";
import { HotProductRequestContext, HotProductsService } from "./hot-products.service";
import { AdminHotProductListQueryDto } from "./dto/admin-hot-product-list-query.dto";
import { CreateHotProductDto } from "./dto/create-hot-product.dto";
import { UpdateHotProductDto } from "./dto/update-hot-product.dto";
import { PreviewUrlDto } from "./dto/preview-url.dto";

const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Mã sản phẩm không hợp lệ") });

/**
 * Feature: hot-products (ARCHITECTURE.md "Admin API"). Same role split as
 * `AdminProductKeywordsController`: controller-level `PLATFORM_VIEWER`
 * minimum (read stays viewer-visible), method-level `PLATFORM_ADMIN`
 * override on every mutating route (including `preview-url`, since it makes
 * the server issue an outbound request, and `refresh`).
 *
 * Route order matters: the static `preview-url` / `refresh` POST routes are
 * declared before any other POST so they can never be shadowed.
 */
@Controller("admin/hot-products")
@UseGuards(AdminAuthGuard)
@RequireAdminRole(AdminRole.PLATFORM_VIEWER)
export class AdminHotProductsController {
  constructor(private readonly service: HotProductsService) {}

  private ctx(admin: AuthenticatedAdmin, req: Request): HotProductRequestContext {
    return {
      adminUserId: admin.adminUserId,
      requestId: req.requestId,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"] as string,
    };
  }

  @Get()
  list(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Query() query: AdminHotProductListQueryDto) {
    return this.service.adminList(query, this.ctx(admin, req));
  }

  @Post("preview-url")
  @RequireAdminRole(AdminRole.PLATFORM_ADMIN)
  previewUrl(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Body() dto: PreviewUrlDto) {
    return this.service.previewUrl(dto, this.ctx(admin, req));
  }

  @Post("refresh")
  @RequireAdminRole(AdminRole.PLATFORM_ADMIN)
  refresh(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.service.adminRefresh(this.ctx(admin, req));
  }

  @Post()
  @RequireAdminRole(AdminRole.PLATFORM_ADMIN)
  create(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Body() dto: CreateHotProductDto) {
    return this.service.adminCreate(dto, this.ctx(admin, req));
  }

  @Patch(":id")
  @RequireAdminRole(AdminRole.PLATFORM_ADMIN)
  update(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id", idPipe) id: string, @Body() dto: UpdateHotProductDto) {
    return this.service.adminUpdate(id, dto, this.ctx(admin, req));
  }

  @Delete(":id")
  @RequireAdminRole(AdminRole.PLATFORM_ADMIN)
  async remove(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request, @Param("id", idPipe) id: string) {
    await this.service.adminDelete(id, this.ctx(admin, req));
    return { deleted: true };
  }
}
