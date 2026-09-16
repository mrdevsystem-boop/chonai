import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Reflector } from "@nestjs/core";
import { Request } from "express";
import { AdminRole } from "../../database/entities/admin-user.entity";
import { AuthenticatedAdmin } from "../decorators/current-admin.decorator";
import { ADMIN_ROLES_KEY } from "../decorators/require-admin-role.decorator";

interface AdminAccessTokenPayload {
  sub: string;
  role: AdminRole;
  type: "admin-access";
}

/**
 * Admin platform authentication/authorization — a dedicated model, entirely
 * separate from consumer JwtAuthGuard/FamilyRoleGuard (C15). Never shares a
 * token, secret, or role enum with the consumer auth path.
 */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw new UnauthorizedException("Missing bearer token");
    }
    const token = header.slice("Bearer ".length);
    let payload: AdminAccessTokenPayload;
    try {
      payload = this.jwt.verify<AdminAccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException("Invalid or expired token");
    }
    if (payload.type !== "admin-access") {
      throw new UnauthorizedException("Invalid token type");
    }
    const admin: AuthenticatedAdmin = { adminUserId: payload.sub, role: payload.role };

    const requiredRoles = this.reflector.getAllAndOverride<AdminRole[] | undefined>(ADMIN_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const roleOrder: AdminRole[] = [AdminRole.PLATFORM_VIEWER, AdminRole.PLATFORM_SUPPORT, AdminRole.PLATFORM_ADMIN];
    const minRequired = requiredRoles && requiredRoles.length > 0 ? requiredRoles[0] : AdminRole.PLATFORM_VIEWER;
    if (roleOrder.indexOf(admin.role) < roleOrder.indexOf(minRequired)) {
      throw new ForbiddenException("Insufficient admin role");
    }

    (req as Request & { adminUser: AuthenticatedAdmin }).adminUser = admin;
    return true;
  }
}
