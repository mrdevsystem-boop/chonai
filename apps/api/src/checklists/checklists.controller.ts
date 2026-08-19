import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { RequestContext } from "../common/request-context";
import { ChecklistsService } from "./checklists.service";
import { CreateChecklistDto } from "./dto/create-checklist.dto";
import { UpdateChecklistDto } from "./dto/update-checklist.dto";
import { CreateChecklistItemDto } from "./dto/create-checklist-item.dto";
import { UpdateChecklistItemDto } from "./dto/update-checklist-item.dto";

/** Approved endpoints — family-os-mvp-spec/docs/API.md §Checklists. */
@Controller("checklists")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class ChecklistsController {
  constructor(private readonly checklists: ChecklistsService) {}

  private ctx(user: AuthenticatedUser, req: Request): RequestContext {
    return { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query("familyId") familyId: string) {
    return this.checklists.list(user.userId, familyId);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateChecklistDto, @Req() req: Request) {
    return this.checklists.create(user.userId, dto, this.ctx(user, req));
  }

  @Get(":id")
  get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.checklists.getById(user.userId, id);
  }

  @Patch(":id")
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdateChecklistDto, @Req() req: Request) {
    return this.checklists.update(user.userId, id, dto, this.ctx(user, req));
  }

  @Delete(":id")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Req() req: Request) {
    await this.checklists.delete(user.userId, id, this.ctx(user, req));
    return { deleted: true };
  }

  @Post(":id/items")
  addItem(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: CreateChecklistItemDto, @Req() req: Request) {
    return this.checklists.addItem(user.userId, id, dto, this.ctx(user, req));
  }

  @Patch(":id/items/:itemId")
  updateItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
    @Body() dto: UpdateChecklistItemDto,
    @Req() req: Request
  ) {
    return this.checklists.updateItem(user.userId, id, itemId, dto, this.ctx(user, req));
  }

  @Delete(":id/items/:itemId")
  async removeItem(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("itemId") itemId: string, @Req() req: Request) {
    await this.checklists.deleteItem(user.userId, id, itemId, this.ctx(user, req));
    return { deleted: true };
  }

  @Post(":id/items/:itemId/complete")
  completeItem(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("itemId") itemId: string, @Req() req: Request) {
    return this.checklists.completeItem(user.userId, id, itemId, this.ctx(user, req));
  }
}
