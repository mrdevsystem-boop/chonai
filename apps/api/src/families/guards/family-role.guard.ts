import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Reflector } from "@nestjs/core";
import { Request } from "express";
import { Repository } from "typeorm";
import { FamilyMember, FamilyRole } from "../../database/entities/family-member.entity";
import { AuthenticatedUser } from "../../auth/decorators/current-user.decorator";
import { FAMILY_ROLES_KEY } from "../decorators/require-family-role.decorator";

declare module "express-serve-static-core" {
  interface Request {
    familyMembership?: FamilyMember;
  }
}

/**
 * Re-checks family membership/role server-side on every request, exactly as
 * a human-initiated request would be checked — the design's "backend is
 * authoritative" rule (C13/C14, IMPLEMENTATION_PLAN.md §15). Must run after
 * JwtAuthGuard (needs req.user) and expects a `:familyId` route param.
 */
@Injectable()
export class FamilyRoleGuard implements CanActivate {
  constructor(
    @InjectRepository(FamilyMember) private readonly members: Repository<FamilyMember>,
    private readonly reflector: Reflector
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user: AuthenticatedUser }>();
    const familyId = req.params.familyId;
    const membership = await this.members.findOne({ where: { familyId, userId: req.user.userId } });
    if (!membership) {
      throw new ForbiddenException("Not a member of this family");
    }
    const requiredRoles = this.reflector.get<FamilyRole[] | undefined>(FAMILY_ROLES_KEY, context.getHandler());
    if (requiredRoles && requiredRoles.length > 0 && !requiredRoles.includes(membership.role)) {
      throw new ForbiddenException("Insufficient family role");
    }
    req.familyMembership = membership;
    return true;
  }
}
