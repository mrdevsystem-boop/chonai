import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import { Request, Response } from "express";
import { QueryFailedError } from "typeorm";

interface ErrorBody {
  code: string;
  message: string;
  retryAfterSeconds?: number;
}

/**
 * Wraps every error response in the approved envelope
 * (family-os-mvp-spec/docs/API.md): { error: { code, message, requestId } }.
 * Never includes a raw stack trace in the response body (IMPLEMENTATION_PLAN.md §28).
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: ErrorBody = { code: "INTERNAL_ERROR", message: "Internal server error" };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === "string") {
        body = { code: this.codeFromStatus(status), message: response };
      } else {
        const r = response as Record<string, unknown>;
        body = {
          code: (r.code as string) ?? this.codeFromStatus(status),
          message: Array.isArray(r.message) ? r.message.join("; ") : ((r.message as string) ?? exception.message),
          retryAfterSeconds: r.retryAfterSeconds as number | undefined,
        };
      }
    } else if (this.isInvalidInputQueryError(exception)) {
      // Slice 09 hardening: a malformed `:id` path param (e.g. a non-UUID
      // string reaching a `WHERE id = $1` on a uuid column) previously fell
      // through as an unhandled 500 leaking a raw QueryFailedError to the
      // logs, across every `:id`-param route in the backend (found live by
      // the Slice 09 contract-regression suite). Mapped centrally here,
      // once, rather than adding a ParseUUIDPipe to ~35 individual route
      // params — same "invalid client input" semantics as a validation
      // failure, never a 500.
      status = HttpStatus.BAD_REQUEST;
      body = { code: "BAD_REQUEST", message: "Invalid identifier" };
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    if (body.retryAfterSeconds !== undefined) {
      res.setHeader("Retry-After", String(body.retryAfterSeconds));
    }
    res.status(status).json({
      error: { code: body.code, message: body.message, requestId: req.requestId },
    });
  }

  /**
   * Postgres error code `22P02` = invalid_text_representation — covers a
   * malformed uuid (and similarly-typed) literal reaching the query
   * builder. Never matches on message text (which could contain a raw
   * SQL fragment) — only the driver's own stable error code.
   */
  private isInvalidInputQueryError(exception: unknown): boolean {
    if (!(exception instanceof QueryFailedError)) return false;
    const driverError = (exception as QueryFailedError & { driverError?: { code?: string } }).driverError;
    return driverError?.code === "22P02";
  }

  private codeFromStatus(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return "BAD_REQUEST";
      case HttpStatus.UNAUTHORIZED:
        return "UNAUTHORIZED";
      case HttpStatus.FORBIDDEN:
        return "FORBIDDEN";
      case HttpStatus.NOT_FOUND:
        return "NOT_FOUND";
      case HttpStatus.CONFLICT:
        return "CONFLICT";
      case HttpStatus.TOO_MANY_REQUESTS:
        return "RATE_LIMITED";
      case HttpStatus.NOT_IMPLEMENTED:
        return "NOT_IMPLEMENTED";
      case HttpStatus.BAD_GATEWAY:
        return "LLM_PROVIDER_ERROR";
      case HttpStatus.SERVICE_UNAVAILABLE:
        return "SERVICE_UNAVAILABLE";
      default:
        return "INTERNAL_ERROR";
    }
  }
}
