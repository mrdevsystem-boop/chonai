import { ForbiddenException } from "@nestjs/common";
import { TasksService } from "./tasks.service";
import { TaskStatus, TaskPriority } from "../database/entities/task.entity";
import { RequestContext } from "../common/request-context";

describe("TasksService", () => {
  let service: TasksService;
  let tasksRepo: any;
  let membersRepo: any;
  let notifications: any;
  let audit: any;
  let cache: any;

  const familyId = "family-1";
  const userId = "user-1";
  const ctx: RequestContext = { userId, requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    tasksRepo = {
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: "task-1", ...x })),
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
      delete: jest.fn(),
    };
    membersRepo = {
      findOne: jest.fn(async () => ({ id: "member-1", familyId, userId, role: "MEMBER" })),
    };
    notifications = { enqueue: jest.fn() };
    audit = { record: jest.fn() };
    cache = { getOrSet: jest.fn((_key: string, loader: () => Promise<unknown>) => loader()), invalidate: jest.fn(), invalidateMany: jest.fn() };
    service = new TasksService(tasksRepo, membersRepo, notifications, audit, cache);
  });

  describe("create", () => {
    it("throws ForbiddenException when the actor is not a family member", async () => {
      membersRepo.findOne.mockResolvedValueOnce(null);
      await expect(
        service.create(userId, { familyId, title: "Test" } as any, ctx)
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("enqueues a notification when a task is assigned to someone else", async () => {
      await service.create(userId, { familyId, title: "Test", assigneeId: "other-user" } as any, ctx);
      expect(notifications.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({ dedupeKey: "task-assigned:task-1", userId: "other-user" })
      );
    });

    it("does not enqueue a notification when self-assigned", async () => {
      await service.create(userId, { familyId, title: "Test", assigneeId: userId } as any, ctx);
      expect(notifications.enqueue).not.toHaveBeenCalled();
    });

    it("writes a TASK_CREATE audit row and invalidates the family's task-list cache", async () => {
      await service.create(userId, { familyId, title: "Test" } as any, ctx);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "TASK_CREATE", resourceId: "task-1", familyId }));
      expect(cache.invalidate).toHaveBeenCalledWith(`tasks:list:${familyId}`);
    });
  });

  describe("lifecycle transitions (C8)", () => {
    function mockTaskWithStatus(status: TaskStatus) {
      tasksRepo.findOne.mockResolvedValue({
        id: "task-1",
        familyId,
        createdBy: userId,
        status,
        priority: TaskPriority.NORMAL,
      });
    }

    it("allows TODO -> IN_PROGRESS", async () => {
      mockTaskWithStatus(TaskStatus.TODO);
      const result = await service.start(userId, "task-1", ctx);
      expect(result.status).toBe(TaskStatus.IN_PROGRESS);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "TASK_START", resourceId: "task-1" }));
    });

    it("allows TODO -> COMPLETED directly", async () => {
      mockTaskWithStatus(TaskStatus.TODO);
      const result = await service.complete(userId, "task-1", ctx);
      expect(result.status).toBe(TaskStatus.COMPLETED);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "TASK_COMPLETE", resourceId: "task-1" }));
    });

    it("allows IN_PROGRESS -> CANCELLED", async () => {
      mockTaskWithStatus(TaskStatus.IN_PROGRESS);
      const result = await service.cancel(userId, "task-1", ctx);
      expect(result.status).toBe(TaskStatus.CANCELLED);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "TASK_CANCEL", resourceId: "task-1" }));
    });

    it("rejects COMPLETED -> IN_PROGRESS (no reopen path, C8 supersedes API.md)", async () => {
      mockTaskWithStatus(TaskStatus.COMPLETED);
      await expect(service.start(userId, "task-1", ctx)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("rejects CANCELLED -> COMPLETED", async () => {
      mockTaskWithStatus(TaskStatus.CANCELLED);
      await expect(service.complete(userId, "task-1", ctx)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("notifies the task creator on completion by someone else", async () => {
      tasksRepo.findOne.mockResolvedValue({
        id: "task-1",
        familyId,
        createdBy: "creator-user",
        status: TaskStatus.TODO,
        priority: TaskPriority.NORMAL,
      });
      await service.complete(userId, "task-1", ctx);
      expect(notifications.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({ dedupeKey: "task-completed:task-1", userId: "creator-user" })
      );
    });
  });

  describe("update/delete — audit", () => {
    it("update writes TASK_UPDATE and invalidates both caches", async () => {
      tasksRepo.findOne.mockResolvedValue({ id: "task-1", familyId, status: TaskStatus.TODO, priority: TaskPriority.NORMAL });
      await service.update(userId, "task-1", { title: "New title" } as any, ctx);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "TASK_UPDATE", resourceId: "task-1" }));
      expect(cache.invalidateMany).toHaveBeenCalledWith([`tasks:detail:task-1`, `tasks:list:${familyId}`]);
    });

    it("delete writes TASK_DELETE", async () => {
      tasksRepo.findOne.mockResolvedValue({ id: "task-1", familyId, status: TaskStatus.TODO, priority: TaskPriority.NORMAL });
      await service.delete(userId, "task-1", ctx);
      expect(tasksRepo.delete).toHaveBeenCalledWith("task-1");
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "TASK_DELETE", resourceId: "task-1" }));
    });
  });
});
