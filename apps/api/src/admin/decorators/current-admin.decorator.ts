import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { AdminRole } from "../../database/entities/admin-user.entity";

export interface AuthenticatedAdmin {
  adminUserId: string;
  role: AdminRole;
}

export const CurrentAdmin = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthenticatedAdmin => {
  const req = ctx.switchToHttp().getRequest();
  return req.adminUser;
});
