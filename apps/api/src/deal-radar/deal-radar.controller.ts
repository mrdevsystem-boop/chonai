import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { RequestContext } from "../common/request-context";
import { DealWatchlistStatus } from "../database/entities/deal-watchlist-item.entity";
import { DealRadarService } from "./deal-radar.service";
import { CreateWatchlistItemDto } from "./dto/create-watchlist-item.dto";
import { UpdateWatchlistItemDto } from "./dto/update-watchlist-item.dto";
import { CreatePriceAlertDto } from "./dto/create-price-alert.dto";
import { UpdatePriceAlertDto } from "./dto/update-price-alert.dto";

/** CHONAI_API_DB_CONTRACT.md §2 (DEAL RADAR) — all watchlist/alerts/subscription routes are owner-only (own-user, structural). */
@Controller("deal-radar")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class DealRadarController {
  constructor(private readonly dealRadar: DealRadarService) {}

  private ctx(user: AuthenticatedUser, req: Request): RequestContext {
    return { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
  }

  @Get("watchlist")
  listWatchlist(@CurrentUser() user: AuthenticatedUser, @Query("status") status?: DealWatchlistStatus) {
    return this.dealRadar.listWatchlist(user.userId, status);
  }

  @Post("watchlist")
  addToWatchlist(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateWatchlistItemDto, @Req() req: Request) {
    return this.dealRadar.addToWatchlist(user.userId, dto, this.ctx(user, req));
  }

  @Patch("watchlist/:id")
  updateWatchlistItem(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdateWatchlistItemDto, @Req() req: Request) {
    return this.dealRadar.updateWatchlistItem(user.userId, id, dto, this.ctx(user, req));
  }

  @Get("products/:id/price-history")
  getPriceHistory(@Param("id") id: string, @Query("range") range = "30d") {
    return this.dealRadar.getPriceHistory(id, range);
  }

  @Post("price-alerts")
  createPriceAlert(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePriceAlertDto, @Req() req: Request) {
    return this.dealRadar.createPriceAlert(user.userId, dto, this.ctx(user, req));
  }

  @Patch("price-alerts/:id")
  updatePriceAlert(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdatePriceAlertDto, @Req() req: Request) {
    return this.dealRadar.updatePriceAlert(user.userId, id, dto, this.ctx(user, req));
  }

  @Delete("price-alerts/:id")
  async deletePriceAlert(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Req() req: Request) {
    await this.dealRadar.deletePriceAlert(user.userId, id, this.ctx(user, req));
    return { deleted: true };
  }

  @Get("subscription")
  getSubscription(@CurrentUser() user: AuthenticatedUser) {
    return this.dealRadar.getSubscription(user.userId);
  }

  @Post("subscription/upgrade")
  upgradeSubscription() {
    return this.dealRadar.upgradeSubscription();
  }
}
