import { SetMetadata } from "@nestjs/common";
import { AdminRole } from "../../database/entities/admin-user.entity";

export const ADMIN_ROLES_KEY = "adminRoles";

/**
 * C15: PLATFORM_VIEWER is the minimum for any Admin Web access. All Slice 01
 * admin endpoints are read-only, so PLATFORM_VIEWER is sufficient for every
 * route in this slice — PLATFORM_SUPPORT/PLATFORM_ADMIN exist as an approved
 * role tier for future mutating capability that does not exist yet (C15).
 */
export const RequireAdminRole = (...roles: AdminRole[]) => SetMetadata(ADMIN_ROLES_KEY, roles);
