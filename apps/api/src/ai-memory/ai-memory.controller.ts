import { Body, Controller, Delete, Get, Param, Patch, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { RequestContext } from "../common/request-context";
import { AiMemoryCategory } from "../database/entities/ai-memory-entry.entity";
import { MemoryService } from "./memory.service";
import { PreferencesService } from "./preferences.service";
import { PatchPreferencesDto } from "./dto/patch-preferences.dto";

/**
 * CHONAI_API_DB_CONTRACT.md §4 (AI MEMORY) — every route here is
 * owner-only, structurally scoped to the JWT's own `sub` (same pattern as
 * `PATCH /users/me`, Deal Radar, Business leads/me). No
 * `/ai-memory/connected-accounts` route exists — Owner Decision 6,
 * completely out of scope for this slice.
 */
@Controller("ai-memory")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class AiMemoryController {
  constructor(
    private readonly memory: MemoryService,
    private readonly preferences: PreferencesService
  ) {}

  private ctx(user: AuthenticatedUser, req: Request): RequestContext {
    return { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query("category") category?: AiMemoryCategory) {
    return this.memory.list(user.userId, category);
  }

  @Get("export")
  exportAll(@CurrentUser() user: AuthenticatedUser) {
    return this.memory.exportAll(user.userId);
  }

  @Get("preferences")
  getPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.preferences.get(user.userId);
  }

  @Patch("preferences")
  updatePreferences(@CurrentUser() user: AuthenticatedUser, @Body() dto: PatchPreferencesDto) {
    return this.preferences.update(user.userId, dto);
  }

  @Delete(":id")
  deleteOne(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Req() req: Request) {
    return this.memory.deleteOne(user.userId, id, this.ctx(user, req));
  }

  @Delete()
  deleteAll(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.memory.deleteAll(user.userId, this.ctx(user, req));
  }
}
