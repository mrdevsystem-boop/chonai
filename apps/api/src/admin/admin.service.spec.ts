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

/** Admin Tasks + Notifications completion — Admin Web.dc.html `tasks`/`taskDetail`/`notifications`/`notificationDetail`. */
describe("AdminService — tasks + notifications", () => {
  let service: AdminService;
  let tasksRepo: any;
  let familiesRepo: any;
  let notificationsRepo: any;
  let audit: any;
  const ctx: AdminRequestContext = { adminUserId: "admin-1", requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    const taskQb = {
      orderBy: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn(async () => [{ id: "task-1", familyId: "fam-1", status: "TODO" }]),
    };
    tasksRepo = { createQueryBuilder: jest.fn(() => taskQb), findOne: jest.fn() };
    // Phase 7 (Admin cross-navigation): getTask() now also reads the task's
    // family (for the Family Detail link's display name) — findOne here
    // stands in for that one extra read.
    familiesRepo = { findOne: jest.fn(async () => ({ id: "fam-1", name: "Test Family" })) };
    notificationsRepo = { find: jest.fn(async () => [{ id: "notif-1", familyId: "fam-1" }]), findOne: jest.fn() };
    audit = { record: jest.fn() };
    service = new AdminService(
      {} as any,
      familiesRepo,
      {} as any,
      tasksRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      notificationsRepo,
      audit
    );
  });

  it("listTasks returns rows and writes an ADMIN_TASKS_LIST_VIEW audit entry", async () => {
    const result = await service.listTasks(ctx, {});
    expect(result).toEqual([{ id: "task-1", familyId: "fam-1", status: "TODO" }]);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_TASKS_LIST_VIEW", actorType: "ADMIN" }));
  });

  it("listTasks applies status/familyId filters when provided", async () => {
    const qb = tasksRepo.createQueryBuilder();
    await service.listTasks(ctx, { status: "TODO" as any, familyId: "fam-1" });
    expect(qb.andWhere).toHaveBeenCalledWith("task.status = :status", { status: "TODO" });
    expect(qb.andWhere).toHaveBeenCalledWith("task.familyId = :familyId", { familyId: "fam-1" });
  });

  it("listTasks does not filter when status/familyId are omitted", async () => {
    const qb = tasksRepo.createQueryBuilder();
    await service.listTasks(ctx, {});
    expect(qb.andWhere).not.toHaveBeenCalled();
  });

  it("getTask returns the row (enriched with familyName) and writes an ADMIN_TASK_VIEW audit entry with familyId", async () => {
    tasksRepo.findOne.mockResolvedValue({ id: "task-1", familyId: "fam-1" });
    const result = await service.getTask(ctx, "task-1");
    expect(result).toEqual({ id: "task-1", familyId: "fam-1", familyName: "Test Family" });
    expect(familiesRepo.findOne).toHaveBeenCalledWith({ where: { id: "fam-1" } });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_TASK_VIEW", resourceId: "task-1", familyId: "fam-1" }));
  });

  it("getTask throws NotFoundException for a missing id", async () => {
    tasksRepo.findOne.mockResolvedValue(null);
    await expect(service.getTask(ctx, "missing")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("listNotifications returns rows and writes an ADMIN_NOTIFICATIONS_LIST_VIEW audit entry", async () => {
    const result = await service.listNotifications(ctx);
    expect(result).toEqual([{ id: "notif-1", familyId: "fam-1" }]);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_NOTIFICATIONS_LIST_VIEW", actorType: "ADMIN" }));
    expect(notificationsRepo.find).toHaveBeenCalledWith(expect.objectContaining({ take: 200 }));
  });

  it("getNotification returns the row and writes an ADMIN_NOTIFICATION_VIEW audit entry", async () => {
    notificationsRepo.findOne.mockResolvedValue({ id: "notif-1", familyId: "fam-1" });
    const result = await service.getNotification(ctx, "notif-1");
    expect(result).toEqual({ id: "notif-1", familyId: "fam-1" });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_NOTIFICATION_VIEW", resourceId: "notif-1", familyId: "fam-1" }));
  });

  it("getNotification throws NotFoundException for a missing id", async () => {
    notificationsRepo.findOne.mockResolvedValue(null);
    await expect(service.getNotification(ctx, "missing")).rejects.toBeInstanceOf(NotFoundException);
  });
});
