/**
 * Shared per-request context passed from controller into service mutating
 * methods so every mutation can write a correct audit_logs row (C17,
 * IMPLEMENTATION_PLAN.md Slice 03: "Audit-log write path wired to every
 * mutating endpoint built in Slices 01-02, not just Admin reads"). Mirrors
 * the `AdminRequestContext` pattern already used in `admin/admin.service.ts`.
 */
export interface RequestContext {
  userId: string;
  requestId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}
