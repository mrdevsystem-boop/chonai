import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Injectable, PayloadTooLargeException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Request, Response } from "express";
import { AppConfig } from "../../config/configuration";

/**
 * Feature: avatar-upload (ARCHITECTURE.md §G/§J.7). `FileInterceptor`'s own
 * `limits.fileSize` aborts the multipart stream before the full file is
 * buffered in memory, but @nestjs/platform-express translates that into a
 * plain `PayloadTooLargeException` (413, no `code` field) — the global
 * `HttpExceptionFilter` has no mapping for 413, so without this scoped
 * filter the response would be a generic 413/INTERNAL_ERROR instead of the
 * structured `400 AVATAR_TOO_LARGE` this feature's contract requires.
 * Scoped to `POST /users/me/avatar` only via `@UseFilters()`; every other
 * exception type on that route still falls through to the global filter.
 */
@Injectable()
@Catch(PayloadTooLargeException)
export class AvatarPayloadTooLargeFilter implements ExceptionFilter {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  catch(_exception: PayloadTooLargeException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const maxSizeMb = Math.floor(this.config.get("storage", { infer: true }).avatar.maxFileSizeBytes / (1024 * 1024));
    res.status(HttpStatus.BAD_REQUEST).json({
      error: {
        code: "AVATAR_TOO_LARGE",
        message: `Ảnh vượt quá dung lượng cho phép (tối đa ${maxSizeMb}MB).`,
        requestId: req.requestId,
      },
    });
  }
}
