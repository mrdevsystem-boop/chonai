import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";

/**
 * Wraps every successful response in the approved envelope
 * (family-os-mvp-spec/docs/API.md): { data, meta: { requestId } }.
 *
 * `/metrics` and `/health*` (Slice 09 Owner Decision 2) are deliberately
 * excluded — they live outside `/api/v1` (see `main.ts`) and must return
 * their own conventional bodies (Prometheus plain-text exposition format,
 * a bare liveness/readiness JSON object) rather than the product API
 * envelope, so a scraper/probe never has to unwrap `{ data, meta }` first.
 */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    if (req.path === "/metrics" || req.path.startsWith("/health")) {
      return next.handle();
    }
    return next.handle().pipe(
      map((data) => ({
        data: data ?? null,
        meta: { requestId: req.requestId },
      }))
    );
  }
}
