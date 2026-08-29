import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { FamilyMember } from "../database/entities/family-member.entity";
import { Task, TaskStatus } from "../database/entities/task.entity";
import { NotificationType } from "../database/entities/notification.entity";
import { NotificationsService } from "../notifications/notifications.service";
import { AuditService } from "../audit/audit.service";
import { CacheService } from "../common/cache.service";
import { RequestContext } from "../common/request-context";
import { CreateTaskDto } from "./dto/create-task.dto";
import { UpdateTaskDto } from "./dto/update-task.dto";

/**
 * Task lifecycle (C8, approved — supersedes the older reopen-capable
 * transition set implied by family-os-mvp-spec/docs/API.md's
 * `POST /tasks/:id/reopen`, per the handoff's own precedence rule that later
 * approved product decisions override earlier embedded spec text):
 * TODO -> IN_PROGRESS -> COMPLETED; TODO/IN_PROGRESS -> CANCELLED (explicit
 * confirmation is the client calling this dedicated endpoint). COMPLETED and
 * CANCELLED are terminal — no reopen path exists.
 */
@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
    @InjectRepository(FamilyMember) private readonly members: Repository<FamilyMember>,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly cache: CacheService
  ) {}

  private async assertMembership(familyId: string, userId: string): Promise<void> {
    const membership = await this.members.findOne({ where: { familyId, userId } });
    if (!membership) throw new ForbiddenException("Not a member of this family");
  }

  private listKey(familyId: string): string {
    return `tasks:list:${familyId}`;
  }
  private detailKey(id: string): string {
    return `tasks:detail:${id}`;
  }

  /**
   * Only the unfiltered (no `due`) list is cached — filtered variants bypass
   * the cache entirely rather than multiplying cache keys per filter value,
   * which would need wildcard/prefix invalidation this design deliberately
   * avoids (§13: one deterministic key per mutation to invalidate).
   */
  async list(userId: string, familyId: string, dueDateFilter?: "today"): Promise<Task[]> {
    await this.assertMembership(familyId, userId);
    const query = () => {
      const qb = this.tasks.createQueryBuilder("task").where("task.familyId = :familyId", { familyId });
      if (dueDateFilter === "today") {
        qb.andWhere("task.dueAt >= :start AND task.dueAt < :end", {
          start: new Date(new Date().setHours(0, 0, 0, 0)),
          end: new Date(new Date().setHours(24, 0, 0, 0)),
        });
      }
      return qb.getMany();
    };
    if (dueDateFilter) return query();
    return this.cache.getOrSet(this.listKey(familyId), query);
  }

  async create(userId: string, dto: CreateTaskDto, ctx: RequestContext): Promise<Task> {
    await this.assertMembership(dto.familyId, userId);
    const task = await this.tasks.save(
      this.tasks.create({
        familyId: dto.familyId,
        title: dto.title,
        description: dto.description ?? null,
        assigneeId: dto.assigneeId ?? null,
        createdBy: userId,
        priority: dto.priority,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
      })
    );
    if (task.assigneeId && task.assigneeId !== userId) {
      await this.notifications.enqueue({
        dedupeKey: `task-assigned:${task.id}`,
        userId: task.assigneeId,
        familyId: task.familyId,
        type: NotificationType.TASK_ASSIGNED,
        title: `You were assigned: ${task.title}`,
      });
    }
    await this.cache.invalidate(this.listKey(task.familyId));
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "TASK_CREATE",
      resourceType: "task",
      resourceId: task.id,
      familyId: task.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return task;
  }

  async getById(userId: string, id: string): Promise<Task> {
    return this.cache.getOrSet(this.detailKey(id), async () => {
      const task = await this.tasks.findOne({ where: { id } });
      if (!task) throw new NotFoundException("Task not found");
      await this.assertMembership(task.familyId, userId);
      return task;
    });
  }

  private async invalidateTask(task: Task): Promise<void> {
    await this.cache.invalidateMany([this.detailKey(task.id), this.listKey(task.familyId)]);
  }

  private async recordMutation(action: string, task: Task, ctx: RequestContext, metadata?: Record<string, unknown>): Promise<void> {
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action,
      resourceType: "task",
      resourceId: task.id,
      familyId: task.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: metadata ?? null,
    });
  }

  async update(userId: string, id: string, dto: UpdateTaskDto, ctx: RequestContext): Promise<Task> {
    const task = await this.getById(userId, id);
    Object.assign(task, {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.assigneeId !== undefined && { assigneeId: dto.assigneeId }),
      ...(dto.priority !== undefined && { priority: dto.priority }),
      ...(dto.dueAt !== undefined && { dueAt: dto.dueAt ? new Date(dto.dueAt) : null }),
    });
    const saved = await this.tasks.save(task);
    await this.invalidateTask(saved);
    await this.recordMutation("TASK_UPDATE", saved, ctx);
    return saved;
  }

  async delete(userId: string, id: string, ctx: RequestContext): Promise<void> {
    const task = await this.getById(userId, id);
    await this.tasks.delete(id);
    await this.invalidateTask(task);
    await this.recordMutation("TASK_DELETE", task, ctx);
  }

  async start(userId: string, id: string, ctx: RequestContext): Promise<Task> {
    const task = await this.getById(userId, id);
    this.assertTransition(task.status, TaskStatus.IN_PROGRESS);
    task.status = TaskStatus.IN_PROGRESS;
    const saved = await this.tasks.save(task);
    await this.invalidateTask(saved);
    await this.recordMutation("TASK_START", saved, ctx);
    return saved;
  }

  async complete(userId: string, id: string, ctx: RequestContext): Promise<Task> {
    const task = await this.getById(userId, id);
    this.assertTransition(task.status, TaskStatus.COMPLETED);
    task.status = TaskStatus.COMPLETED;
    task.completedAt = new Date();
    const saved = await this.tasks.save(task);
    if (saved.createdBy !== userId) {
      await this.notifications.enqueue({
        dedupeKey: `task-completed:${saved.id}`,
        userId: saved.createdBy,
        familyId: saved.familyId,
        type: NotificationType.TASK_COMPLETED,
        title: `Completed: ${saved.title}`,
      });
    }
    await this.invalidateTask(saved);
    await this.recordMutation("TASK_COMPLETE", saved, ctx);
    return saved;
  }

  /** Confirmation is the client explicitly calling this endpoint (C8). */
  async cancel(userId: string, id: string, ctx: RequestContext): Promise<Task> {
    const task = await this.getById(userId, id);
    this.assertTransition(task.status, TaskStatus.CANCELLED);
    task.status = TaskStatus.CANCELLED;
    task.cancelledAt = new Date();
    const saved = await this.tasks.save(task);
    await this.invalidateTask(saved);
    await this.recordMutation("TASK_CANCEL", saved, ctx);
    return saved;
  }

  private assertTransition(from: TaskStatus, to: TaskStatus): void {
    const allowed: Record<TaskStatus, TaskStatus[]> = {
      [TaskStatus.TODO]: [TaskStatus.IN_PROGRESS, TaskStatus.COMPLETED, TaskStatus.CANCELLED],
      [TaskStatus.IN_PROGRESS]: [TaskStatus.COMPLETED, TaskStatus.CANCELLED],
      [TaskStatus.COMPLETED]: [],
      [TaskStatus.CANCELLED]: [],
    };
    if (!allowed[from].includes(to)) {
      throw new ForbiddenException(`Cannot transition task from ${from} to ${to}`);
    }
  }
}
