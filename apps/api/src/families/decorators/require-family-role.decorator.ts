import { SetMetadata } from "@nestjs/common";
import { FamilyRole } from "../../database/entities/family-member.entity";

export const FAMILY_ROLES_KEY = "familyRoles";

/**
 * Declares the minimum acceptable set of FamilyRole (C7) values for a route.
 * Omit entirely to require membership only (any role, i.e. "view" access).
 * Backend is authoritative (IMPLEMENTATION_PLAN.md §15) — this guard is the
 * enforcement mechanism, not the frontend hiding a button.
 */
export const RequireFamilyRole = (...roles: FamilyRole[]) => SetMetadata(FAMILY_ROLES_KEY, roles);
