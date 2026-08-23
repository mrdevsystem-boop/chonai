import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Request } from "express";
import { AuthenticatedUser } from "../decorators/current-user.decorator";

interface AccessTokenPayload {
  sub: string;
  phone: string | null;
  type: "access";
}

/**
 * Consumer authentication guard (Mobile + User Web). Backend is authoritative
 * for authorization — this guard only establishes identity; role checks are
 * separate guards (e.g. FamilyRoleGuard) per IMPLEMENTATION_PLAN.md §15.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw new UnauthorizedException("Missing bearer token");
    }
    const token = header.slice("Bearer ".length);
    let payload: AccessTokenPayload;
    try {
      payload = this.jwt.verify<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException("Invalid or expired token");
    }
    if (payload.type !== "access") {
      throw new UnauthorizedException("Invalid token type");
    }
    const user: AuthenticatedUser = { userId: payload.sub, phone: payload.phone };
    (req as Request & { user: AuthenticatedUser }).user = user;
    return true;
  }
}
