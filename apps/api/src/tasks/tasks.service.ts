import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { FamilyMember } from "../database/entities/family-member.entity";
import { Task, TaskStatus } from "../database/entities/task.entity";
import { NotificationType } from "../database/entities/notification.entity";
import { NotificationsService } from "../notifications/notifications.service";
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
    private readonly notifications: NotificationsService
  ) {}

  private async assertMembership(familyId: string, userId: string): Promise<void> {
    const membership = await this.members.findOne({ where: { familyId, userId } });
    if (!membership) throw new ForbiddenException("Not a member of this family");
  }

  async list(userId: string, familyId: string, dueDateFilter?: "today"): Promise<Task[]> {
    await this.assertMembership(familyId, userId);
    const qb = this.tasks.createQueryBuilder("task").where("task.familyId = :familyId", { familyId });
    if (dueDateFilter === "today") {
      qb.andWhere("task.dueAt >= :start AND task.dueAt < :end", {
        start: new Date(new Date().setHours(0, 0, 0, 0)),
        end: new Date(new Date().setHours(24, 0, 0, 0)),
      });
    }
    return qb.getMany();
  }

  async create(userId: string, dto: CreateTaskDto): Promise<Task> {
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
    return task;
  }

  async getById(userId: string, id: string): Promise<Task> {
    const task = await this.tasks.findOne({ where: { id } });
    if (!task) throw new NotFoundException("Task not found");
    await this.assertMembership(task.familyId, userId);
    return task;
  }

  async update(userId: string, id: string, dto: UpdateTaskDto): Promise<Task> {
    const task = await this.getById(userId, id);
    Object.assign(task, {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.assigneeId !== undefined && { assigneeId: dto.assigneeId }),
      ...(dto.priority !== undefined && { priority: dto.priority }),
      ...(dto.dueAt !== undefined && { dueAt: new Date(dto.dueAt) }),
    });
    return this.tasks.save(task);
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.getById(userId, id);
    await this.tasks.delete(id);
  }

  async start(userId: string, id: string): Promise<Task> {
    const task = await this.getById(userId, id);
    this.assertTransition(task.status, TaskStatus.IN_PROGRESS);
    task.status = TaskStatus.IN_PROGRESS;
    return this.tasks.save(task);
  }

  async complete(userId: string, id: string): Promise<Task> {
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
    return saved;
  }

  /** Confirmation is the client explicitly calling this endpoint (C8). */
  async cancel(userId: string, id: string): Promise<Task> {
    const task = await this.getById(userId, id);
    this.assertTransition(task.status, TaskStatus.CANCELLED);
    task.status = TaskStatus.CANCELLED;
    task.cancelledAt = new Date();
    return this.tasks.save(task);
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
