import { ForbiddenException } from "@nestjs/common";
import { TasksService } from "./tasks.service";
import { TaskStatus, TaskPriority } from "../database/entities/task.entity";

describe("TasksService", () => {
  let service: TasksService;
  let tasksRepo: any;
  let membersRepo: any;
  let notifications: any;

  const familyId = "family-1";
  const userId = "user-1";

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
    service = new TasksService(tasksRepo, membersRepo, notifications);
  });

  describe("create", () => {
    it("throws ForbiddenException when the actor is not a family member", async () => {
      membersRepo.findOne.mockResolvedValueOnce(null);
      await expect(
        service.create(userId, { familyId, title: "Test" } as any)
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("enqueues a notification when a task is assigned to someone else", async () => {
      await service.create(userId, { familyId, title: "Test", assigneeId: "other-user" } as any);
      expect(notifications.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({ dedupeKey: "task-assigned:task-1", userId: "other-user" })
      );
    });

    it("does not enqueue a notification when self-assigned", async () => {
      await service.create(userId, { familyId, title: "Test", assigneeId: userId } as any);
      expect(notifications.enqueue).not.toHaveBeenCalled();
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
      const result = await service.start(userId, "task-1");
      expect(result.status).toBe(TaskStatus.IN_PROGRESS);
    });

    it("allows TODO -> COMPLETED directly", async () => {
      mockTaskWithStatus(TaskStatus.TODO);
      const result = await service.complete(userId, "task-1");
      expect(result.status).toBe(TaskStatus.COMPLETED);
    });

    it("allows IN_PROGRESS -> CANCELLED", async () => {
      mockTaskWithStatus(TaskStatus.IN_PROGRESS);
      const result = await service.cancel(userId, "task-1");
      expect(result.status).toBe(TaskStatus.CANCELLED);
    });

    it("rejects COMPLETED -> IN_PROGRESS (no reopen path, C8 supersedes API.md)", async () => {
      mockTaskWithStatus(TaskStatus.COMPLETED);
      await expect(service.start(userId, "task-1")).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("rejects CANCELLED -> COMPLETED", async () => {
      mockTaskWithStatus(TaskStatus.CANCELLED);
      await expect(service.complete(userId, "task-1")).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("notifies the task creator on completion by someone else", async () => {
      tasksRepo.findOne.mockResolvedValue({
        id: "task-1",
        familyId,
        createdBy: "creator-user",
        status: TaskStatus.TODO,
        priority: TaskPriority.NORMAL,
      });
      await service.complete(userId, "task-1");
      expect(notifications.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({ dedupeKey: "task-completed:task-1", userId: "creator-user" })
      );
    });
  });
});
