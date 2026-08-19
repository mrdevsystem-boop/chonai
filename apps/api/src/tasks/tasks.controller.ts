import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { RequestContext } from "../common/request-context";
import { TasksService } from "./tasks.service";
import { CreateTaskDto } from "./dto/create-task.dto";
import { UpdateTaskDto } from "./dto/update-task.dto";

/** Approved endpoints — family-os-mvp-spec/docs/API.md §Tasks, lifecycle per C8. */
@Controller("tasks")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  private ctx(user: AuthenticatedUser, req: Request): RequestContext {
    return { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query("familyId") familyId: string, @Query("due") due?: "today") {
    return this.tasks.list(user.userId, familyId, due);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateTaskDto, @Req() req: Request) {
    return this.tasks.create(user.userId, dto, this.ctx(user, req));
  }

  @Get(":id")
  get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.tasks.getById(user.userId, id);
  }

  @Patch(":id")
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdateTaskDto, @Req() req: Request) {
    return this.tasks.update(user.userId, id, dto, this.ctx(user, req));
  }

  @Delete(":id")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Req() req: Request) {
    await this.tasks.delete(user.userId, id, this.ctx(user, req));
    return { deleted: true };
  }

  @Post(":id/start")
  start(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Req() req: Request) {
    return this.tasks.start(user.userId, id, this.ctx(user, req));
  }

  @Post(":id/complete")
  complete(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Req() req: Request) {
    return this.tasks.complete(user.userId, id, this.ctx(user, req));
  }

  @Post(":id/cancel")
  cancel(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Req() req: Request) {
    return this.tasks.cancel(user.userId, id, this.ctx(user, req));
  }
}
