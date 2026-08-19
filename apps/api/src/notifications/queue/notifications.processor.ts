import { OnWorkerEvent, Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Job } from "bullmq";
import { QueryFailedError, Repository } from "typeorm";
import { Notification } from "../../database/entities/notification.entity";
import { QueueMetricsService } from "../../common/queue-metrics.service";
import { NOTIFICATIONS_QUEUE } from "./notifications.constants";
import { EnqueueNotificationJob } from "../notifications.service";

/** Postgres unique_violation — see notes on the try/catch in process() below. */
const POSTGRES_UNIQUE_VIOLATION = "23505";

/**
 * Consumer for the `notifications` queue (§14/§22). Delivery in Slice 01 =
 * writing the in-app Notification row (no push/email gateway is configured —
 * not specified by any canonical source; FCM/APNs credentials are an
 * explicit pre-Slice-01 prerequisite per IMPLEMENTATION_PLAN.md §J that
 * hasn't been supplied). Idempotent via upsert on `dedupeKey`, so BullMQ's
 * at-least-once retry semantics never create duplicate notifications.
 *
 * SLICE_03 hardening: the pre-check (`findOne` below) is a fast path, not
 * the actual safety guarantee — under concurrent workers processing a
 * duplicate delivery at the same instant, both could pass the check before
 * either saves. The real guarantee is `notifications.dedupe_key`'s DB-level
 * unique index (see the entity). If the second concurrent save loses that
 * race, Postgres raises a unique_violation (`23505`) — caught here and
 * treated as "already delivered" (a no-op success), not a job failure. This
 * is what makes the handler actually safe to run twice/concurrently, not
 * just safe on sequential retries.
 */
@Processor(NOTIFICATIONS_QUEUE)
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    private readonly metrics: QueueMetricsService
  ) {
    super();
  }

  async process(job: Job<EnqueueNotificationJob>): Promise<void> {
    const data = job.data;
    const existing = await this.notifications.findOne({ where: { dedupeKey: data.dedupeKey } });
    if (existing) {
      this.logger.debug(`Notification already delivered for dedupeKey=${data.dedupeKey}, skipping`);
      return;
    }
    try {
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
    } catch (err) {
      if (err instanceof QueryFailedError && (err.driverError as { code?: string } | undefined)?.code === POSTGRES_UNIQUE_VIOLATION) {
        this.logger.debug(`Concurrent delivery race for dedupeKey=${data.dedupeKey}, treating as already-delivered`);
        return;
      }
      throw err;
    }
  }

  /** §14 monitoring counters — see QueueMetricsService for scope. */
  @OnWorkerEvent("completed")
  onCompleted(): void {
    void this.metrics.increment(NOTIFICATIONS_QUEUE, "completed");
  }

  /**
   * §14: "failed jobs after max retries move to a failed-job store for
   * manual/alerted review — never silently dropped." BullMQ already retains
   * failed jobs (`removeOnFail: 100` in NotificationsService.enqueue, a
   * bounded review store, not unbounded). This logs each failure at ERROR
   * level so it's visible in whatever log aggregation exists — the "alerted
   * review" mechanism itself (a dashboard/alert rule) is §26 Observability,
   * a later slice's scope, not built here.
   */
  @OnWorkerEvent("failed")
  onFailed(job: Job<EnqueueNotificationJob> | undefined, error: Error): void {
    const willRetry = job ? job.attemptsMade < (job.opts.attempts ?? 1) : false;
    void this.metrics.increment(NOTIFICATIONS_QUEUE, willRetry ? "retried" : "failed");
    this.logger.error(`Job ${job?.id} failed (attempt ${job?.attemptsMade}/${job?.opts.attempts}): ${error.message}`);
  }
}
