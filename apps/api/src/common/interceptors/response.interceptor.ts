import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";

/**
 * Wraps every successful response in the approved envelope
 * (family-os-mvp-spec/docs/API.md): { data, meta: { requestId } }.
 */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    return next.handle().pipe(
      map((data) => ({
        data: data ?? null,
        meta: { requestId: req.requestId },
      }))
    );
  }
}
