import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from "@nestjs/common";
import { Request, Response } from "express";
import { Observable, tap } from "rxjs";
import { MetricsService } from "./metrics.service";

/**
 * Slice 09 Owner Decision 2: request latency + HTTP error rate metrics, and
 * one structured (JSON) log line per request carrying the existing
 * `request_id` correlation id (`RequestIdMiddleware`, already in place
 * since Slice 01) alongside method/route/status/duration. This is
 * additive — it does not replace NestJS's own `Logger` calls used
 * elsewhere in the app, only adds a dedicated, machine-parseable access
 * log, the same idiom load balancers/API gateways use in production.
 *
 * Route label uses the matched Express route pattern (`req.route.path`,
 * e.g. `/tasks/:id`), not the literal URL, to avoid unbounded metric
 * cardinality from path parameters (a well-known Prometheus anti-pattern).
 */
@Injectable()
export class MetricsLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger("HTTP");

  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const start = process.hrtime.bigint();

    const finish = () => {
      const durationSeconds = Number(process.hrtime.bigint() - start) / 1e9;
      const route = (req.route?.path as string | undefined) ?? req.path;
      const statusCode = res.statusCode;

      this.metrics.observeHttpRequest(req.method, route, statusCode, durationSeconds);

      this.logger.log(
        JSON.stringify({
          requestId: req.requestId,
          method: req.method,
          route,
          statusCode,
          durationMs: Math.round(durationSeconds * 1000),
        })
      );
    };

    return next.handle().pipe(tap({ next: finish, error: finish }));
  }
}
