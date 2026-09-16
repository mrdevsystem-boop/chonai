import { Body, Controller, Delete, Patch, Post, Req, UseFilters, UseGuards, UseInterceptors, UploadedFile } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { CurrentUser, AuthenticatedUser } from "../auth/decorators/current-user.decorator";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { RequestContext } from "../common/request-context";
import { AvatarValidationException } from "../common/exceptions/avatar-validation.exception";
import { AvatarPayloadTooLargeFilter } from "../common/filters/avatar-payload-too-large.filter";
import { UsersService } from "./users.service";
import { UpdateMeDto } from "./dto/update-me.dto";

/**
 * `FileInterceptor`'s `limits.fileSize` is Nest decorator metadata, applied
 * at class-definition time — before Nest's DI container (and therefore
 * `ConfigService`) exists. Reads `process.env` directly with the exact same
 * default-parsing as `config/configuration.ts`'s `storage.avatar.maxFileSizeBytes`
 * rather than introducing a second, divergent config path.
 */
const AVATAR_MAX_FILE_SIZE_BYTES = parseInt(process.env.AVATAR_MAX_FILE_SIZE_BYTES ?? "5242880", 10);

/**
 * Approved endpoint (C3, IMPLEMENTATION_PLAN.md §16: "Profile: PATCH
 * /users/me (displayName, avatar only, C3)"). "Own-user" authorization is
 * structural, not a separate check: the target is always the JWT's own
 * `sub` (via @CurrentUser()) — there is no :id param, so there is nothing
 * to spoof (same pattern as the existing GET /auth/me).
 *
 * `POST /users/me/avatar` and `DELETE /users/me/avatar` (feature:
 * avatar-upload, docs/features/avatar-upload/ARCHITECTURE.md §G) reuse this
 * same guard pair and own-user-only structural pattern — no new guard
 * class, no :id/:userId param anywhere.
 */
@Controller("users")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Patch("me")
  updateMe(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateMeDto, @Req() req: Request) {
    const ctx: RequestContext = { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
    return this.users.updateMe(user.userId, dto, ctx);
  }

  @Post("me/avatar")
  @UseInterceptors(FileInterceptor("avatar", { limits: { fileSize: AVATAR_MAX_FILE_SIZE_BYTES } }))
  @UseFilters(AvatarPayloadTooLargeFilter)
  uploadAvatar(@CurrentUser() user: AuthenticatedUser, @UploadedFile() file: Express.Multer.File | undefined, @Req() req: Request) {
    if (!file) {
      // UC-AVATARUPLOAD-05: no file part reached the server — never
      // interpreted as "clear the avatar" (that is DELETE /users/me/avatar).
      throw new AvatarValidationException();
    }
    const ctx: RequestContext = { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
    return this.users.uploadAvatar(user.userId, file.buffer, ctx);
  }

  @Delete("me/avatar")
  removeAvatar(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    const ctx: RequestContext = { userId: user.userId, requestId: req.requestId, ipAddress: req.ip, userAgent: req.headers["user-agent"] as string };
    return this.users.removeAvatar(user.userId, ctx);
  }
}
