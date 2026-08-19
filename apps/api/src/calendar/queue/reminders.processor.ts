import { OnWorkerEvent, Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { Job } from "bullmq";
import { NotificationType } from "../../database/entities/notification.entity";
import { NotificationsService } from "../../notifications/notifications.service";
import { QueueMetricsService } from "../../common/queue-metrics.service";
import { REMINDERS_QUEUE } from "./reminders.constants";

export interface ReminderJob {
  eventId: string;
  familyId: string;
  title: string;
  startAt: string;
  recipientUserIds: string[];
}

/**
 * Consumer for the `reminders` queue (IMPLEMENTATION_PLAN.md §35 Slice 02).
 * A reminder's job is only "when" — delivery itself is handed off to the
 * already-proven `notifications` queue/worker (§14/§22), so reminders don't
 * duplicate delivery/idempotency logic Slice 01 already built and verified.
 * Idempotent the same way NotificationsService.enqueue already is: each
 * recipient's dedupeKey is unique per event, so a retried reminder job never
 * produces a duplicate notification row.
 */
@Processor(REMINDERS_QUEUE)
export class RemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(RemindersProcessor.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly metrics: QueueMetricsService
  ) {
    super();
  }

  async process(job: Job<ReminderJob>): Promise<void> {
    const { eventId, familyId, title, recipientUserIds } = job.data;
    this.logger.debug(`Firing reminder for event ${eventId} to ${recipientUserIds.length} recipient(s)`);
    for (const userId of recipientUserIds) {
      await this.notifications.enqueue({
        dedupeKey: `event-reminder:${eventId}:${userId}`,
        userId,
        familyId,
        type: NotificationType.CALENDAR_REMINDER,
        title: `Sắp diễn ra: ${title}`,
      });
    }
  }

  /** §14 monitoring counters — see QueueMetricsService for scope. */
  @OnWorkerEvent("completed")
  onCompleted(): void {
    void this.metrics.increment(REMINDERS_QUEUE, "completed");
  }

  /** §14: failed jobs are retained (removeOnFail: 100, CalendarService.scheduleReminder) and logged, never silently dropped. */
  @OnWorkerEvent("failed")
  onFailed(job: Job<ReminderJob> | undefined, error: Error): void {
    const willRetry = job ? job.attemptsMade < (job.opts.attempts ?? 1) : false;
    void this.metrics.increment(REMINDERS_QUEUE, willRetry ? "retried" : "failed");
    this.logger.error(`Job ${job?.id} failed (attempt ${job?.attemptsMade}/${job?.opts.attempts}): ${error.message}`);
  }
}
