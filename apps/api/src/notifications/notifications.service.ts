import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { Queue } from "bullmq";
import { Repository } from "typeorm";
import { Notification, NotificationType } from "../database/entities/notification.entity";
import { NOTIFICATIONS_QUEUE } from "./queue/notifications.constants";

export interface EnqueueNotificationJob {
  /** Natural key for idempotency — the worker upserts on this, safe to enqueue twice. */
  dedupeKey: string;
  userId: string;
  familyId?: string | null;
  type: NotificationType;
  title: string;
  body?: string | null;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    @InjectQueue(NOTIFICATIONS_QUEUE) private readonly queue: Queue<EnqueueNotificationJob>
  ) {}

  /** Producer side — enqueues, never writes the row directly (§14/§22). */
  async enqueue(job: EnqueueNotificationJob): Promise<void> {
    await this.queue.add("deliver", job, {
      // BullMQ job IDs cannot contain ":" (reserved for its own Redis key
      // namespacing) — sanitize while keeping the value traceable. The
      // dedupeKey column's DB-level unique constraint is the real
      // idempotency guarantee (§14); this is a secondary BullMQ-level guard.
      jobId: job.dedupeKey.replace(/:/g, "_"),
      attempts: 5,
      backoff: { type: "exponential", delay: 2000 },
      removeOnComplete: true,
      removeOnFail: 100,
    });
  }

  async list(userId: string, unreadOnly = false): Promise<Notification[]> {
    return this.notifications.find({
      where: unreadOnly ? { userId, readAt: null as unknown as Date } : { userId },
      order: { createdAt: "DESC" },
    });
  }

  /** C11 — bulk mark-all-read, scoped to the authenticated user. */
  async markAllRead(userId: string): Promise<{ updated: number }> {
    const result = await this.notifications
      .createQueryBuilder()
      .update(Notification)
      .set({ readAt: new Date() })
      .where("user_id = :userId AND read_at IS NULL", { userId })
      .execute();
    return { updated: result.affected ?? 0 };
  }
}
