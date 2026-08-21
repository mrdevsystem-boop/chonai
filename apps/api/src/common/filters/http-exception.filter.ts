import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import { Request, Response } from "express";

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
      default:
        return "INTERNAL_ERROR";
    }
  }
}
