import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Job } from "bullmq";
import { Repository } from "typeorm";
import { Notification } from "../../database/entities/notification.entity";
import { NOTIFICATIONS_QUEUE } from "./notifications.constants";
import { EnqueueNotificationJob } from "../notifications.service";

/**
 * Consumer for the `notifications` queue (§14/§22). Delivery in Slice 01 =
 * writing the in-app Notification row (no push/email gateway is configured —
 * not specified by any canonical source; FCM/APNs credentials are an
 * explicit pre-Slice-01 prerequisite per IMPLEMENTATION_PLAN.md §J that
 * hasn't been supplied). Idempotent via upsert on `dedupeKey`, so BullMQ's
 * at-least-once retry semantics never create duplicate notifications.
 */
@Processor(NOTIFICATIONS_QUEUE)
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(@InjectRepository(Notification) private readonly notifications: Repository<Notification>) {
    super();
  }

  async process(job: Job<EnqueueNotificationJob>): Promise<void> {
    const data = job.data;
    const existing = await this.notifications.findOne({ where: { dedupeKey: data.dedupeKey } });
    if (existing) {
      this.logger.debug(`Notification already delivered for dedupeKey=${data.dedupeKey}, skipping`);
      return;
    }
    await this.notifications.save(
      this.notifications.create({
        dedupeKey: data.dedupeKey,
        userId: data.userId,
        familyId: data.familyId ?? null,
        type: data.type,
        title: data.title,
        body: data.body ?? null,
        metadata: data.metadata ?? null,
      })
    );
  }
}
