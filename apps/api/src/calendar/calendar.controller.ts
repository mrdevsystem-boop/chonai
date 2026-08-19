import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { RequestContext } from "../common/request-context";
import { CalendarService } from "./calendar.service";
import { CreateEventDto } from "./dto/create-event.dto";
import { UpdateEventDto } from "./dto/update-event.dto";

/** Approved endpoints — family-os-mvp-spec/docs/API.md §Calendar. */
@Controller("calendar/events")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  private ctx(user: AuthenticatedUser, req: Request): RequestContext {
    return { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query("familyId") familyId: string, @Query("range") range?: "today") {
    return this.calendar.list(user.userId, familyId, range);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateEventDto, @Req() req: Request) {
    return this.calendar.create(user.userId, dto, this.ctx(user, req));
  }

  @Get(":id")
  get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.calendar.getById(user.userId, id);
  }

  @Patch(":id")
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdateEventDto, @Req() req: Request) {
    return this.calendar.update(user.userId, id, dto, this.ctx(user, req));
  }

  @Delete(":id")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Req() req: Request) {
    await this.calendar.delete(user.userId, id, this.ctx(user, req));
    return { deleted: true };
  }
}
