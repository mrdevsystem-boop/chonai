import { NotFoundException } from "@nestjs/common";
import { AdminService, AdminRequestContext } from "./admin.service";

/**
 * Slice 03 scope only — `GET /admin/audit-logs` + `/admin/audit-logs/:id`.
 * No spec previously existed for AdminService's other (Slice 01/02) methods;
 * out of scope to backfill here.
 */
describe("AdminService — audit logs (C17)", () => {
  let service: AdminService;
  let auditLogsRepo: any;
  let audit: any;
  const ctx: AdminRequestContext = { adminUserId: "admin-1", requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    const qb = {
      orderBy: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn(async () => [{ id: "log-1", action: "TASK_CREATE" }]),
    };
    auditLogsRepo = { createQueryBuilder: jest.fn(() => qb), findOne: jest.fn() };
    audit = { record: jest.fn() };
    service = new AdminService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      auditLogsRepo,
      {} as any,
      audit
    );
  });

  it("listAuditLogs returns rows and writes an ADMIN_AUDIT_LOGS_LIST_VIEW audit entry", async () => {
    const result = await service.listAuditLogs(ctx, {});
    expect(result).toEqual([{ id: "log-1", action: "TASK_CREATE" }]);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_AUDIT_LOGS_LIST_VIEW", actorType: "ADMIN" }));
  });

  it("listAuditLogs applies action/resourceType/familyId filters when provided", async () => {
    const qb = auditLogsRepo.createQueryBuilder();
    await service.listAuditLogs(ctx, { action: "TASK_CREATE", resourceType: "task", familyId: "fam-1" });
    expect(qb.andWhere).toHaveBeenCalledWith("log.action = :action", { action: "TASK_CREATE" });
    expect(qb.andWhere).toHaveBeenCalledWith("log.resourceType = :resourceType", { resourceType: "task" });
    expect(qb.andWhere).toHaveBeenCalledWith("log.familyId = :familyId", { familyId: "fam-1" });
  });

  it("listAuditLogs caps the limit at 200 even if a larger value is requested", async () => {
    const qb = auditLogsRepo.createQueryBuilder();
    await service.listAuditLogs(ctx, { limit: 5000 });
    expect(qb.take).toHaveBeenCalledWith(200);
  });

  it("getAuditLog returns the row and writes an ADMIN_AUDIT_LOG_VIEW audit entry", async () => {
    auditLogsRepo.findOne.mockResolvedValue({ id: "log-1", familyId: "fam-1" });
    const result = await service.getAuditLog(ctx, "log-1");
    expect(result).toEqual({ id: "log-1", familyId: "fam-1" });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_AUDIT_LOG_VIEW", resourceId: "log-1", familyId: "fam-1" }));
  });

  it("getAuditLog throws NotFoundException for a missing id", async () => {
    auditLogsRepo.findOne.mockResolvedValue(null);
    await expect(service.getAuditLog(ctx, "missing")).rejects.toBeInstanceOf(NotFoundException);
  });
});
