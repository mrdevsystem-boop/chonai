import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { RequestContext } from "../common/request-context";
import { ShoppingService } from "./shopping.service";
import { CreateShoppingListDto } from "./dto/create-shopping-list.dto";
import { CreateShoppingItemDto } from "./dto/create-shopping-item.dto";
import { UpdateShoppingItemDto } from "./dto/update-shopping-item.dto";

/** Approved endpoints — family-os-mvp-spec/docs/API.md §Shopping (Family Shopping List, not the CHỌNAI Shopping pillar). */
@Controller("shopping")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class ShoppingController {
  constructor(private readonly shopping: ShoppingService) {}

  private ctx(user: AuthenticatedUser, req: Request): RequestContext {
    return { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
  }

  @Get("lists")
  listLists(@CurrentUser() user: AuthenticatedUser, @Query("familyId") familyId: string) {
    return this.shopping.listLists(user.userId, familyId);
  }

  @Post("lists")
  createList(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateShoppingListDto, @Req() req: Request) {
    return this.shopping.createList(user.userId, dto, this.ctx(user, req));
  }

  @Get("lists/:id")
  getList(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.shopping.getListById(user.userId, id);
  }

  @Post("lists/:id/items")
  addItem(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: CreateShoppingItemDto, @Req() req: Request) {
    return this.shopping.addItem(user.userId, id, dto, this.ctx(user, req));
  }

  @Patch("items/:itemId")
  updateItem(@CurrentUser() user: AuthenticatedUser, @Param("itemId") itemId: string, @Body() dto: UpdateShoppingItemDto, @Req() req: Request) {
    return this.shopping.updateItem(user.userId, itemId, dto, this.ctx(user, req));
  }

  @Delete("items/:itemId")
  async removeItem(@CurrentUser() user: AuthenticatedUser, @Param("itemId") itemId: string, @Req() req: Request) {
    await this.shopping.deleteItem(user.userId, itemId, this.ctx(user, req));
    return { deleted: true };
  }

  @Post("items/:itemId/complete")
  completeItem(@CurrentUser() user: AuthenticatedUser, @Param("itemId") itemId: string, @Req() req: Request) {
    return this.shopping.completeItem(user.userId, itemId, this.ctx(user, req));
  }
}
