import { OnWorkerEvent, Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Job } from "bullmq";
import { Repository } from "typeorm";
import { AiAction, AiActionStatus } from "../../database/entities/ai-action.entity";
import { ToolRegistry } from "../tools/tool-registry";
import { QueueMetricsService } from "../../common/queue-metrics.service";
import { AI_ACTIONS_QUEUE, AiActionJob } from "./ai-actions.constants";

/**
 * Consumer for the `ai` queue (IMPLEMENTATION_PLAN.md Slice 04: "ai queue
 * for asynchronous tool execution/long-running actions, following the same
 * retry/idempotency rules as §14"). Confirming an action
 * (`AiService.confirmAction`) only enqueues a job and returns CONFIRMED
 * immediately — this processor performs the actual domain mutation via
 * `ToolRegistry.execute`, which calls the exact same Tasks/Calendar/
 * Checklists/Shopping service methods a human-initiated request would (no
 * AI-specific bypass), so every Slice 03 audit-log/cache-invalidation
 * wiring already in those services fires automatically here.
 *
 * Idempotency (§14) is handled differently than `notifications`/`reminders`:
 * those queues have a natural dedupe key (`dedupeKey`), so a duplicate
 * delivery is a safe no-op. Tool executions (e.g. `create_task`) are NOT
 * naturally idempotent — running the same job twice would create two real
 * tasks. So instead of relying on BullMQ's `attempts`/retry (which would
 * re-run a possibly-already-executed job), this processor checks the
 * action's own status before doing anything: only a `CONFIRMED` action is
 * executed; `EXECUTING`/`COMPLETED`/`FAILED`/`CANCELLED` are all treated as
 * "already handled" and skipped. The queue is configured with `attempts: 1`
 * (see AiService.confirmAction) precisely because automatic retries of a
 * non-idempotent mutation are not safe here — a failure is recorded as
 * `FAILED` on the action itself (inspectable via GET /ai/actions/:id and
 * Admin), not silently retried.
 */
@Processor(AI_ACTIONS_QUEUE)
export class AiActionsProcessor extends WorkerHost {
  private readonly logger = new Logger(AiActionsProcessor.name);

  constructor(
    @InjectRepository(AiAction) private readonly actions: Repository<AiAction>,
    private readonly toolRegistry: ToolRegistry,
    private readonly metrics: QueueMetricsService
  ) {
    super();
  }

  async process(job: Job<AiActionJob>): Promise<void> {
    const action = await this.actions.findOne({ where: { id: job.data.actionId } });
    if (!action) {
      this.logger.warn(`AiAction ${job.data.actionId} not found — nothing to execute`);
      return;
    }
    if (action.status !== AiActionStatus.CONFIRMED) {
      this.logger.debug(`AiAction ${action.id} is already ${action.status} — skipping (idempotent no-op)`);
      return;
    }

    action.status = AiActionStatus.EXECUTING;
    await this.actions.save(action);

    try {
      const resultSummary = await this.toolRegistry.execute(action.actionType, action.userId, action.familyId, action.payload, {
        userId: action.userId,
        requestId: `ai-action-${action.id}`,
        ipAddress: null,
        userAgent: null,
      });
      action.status = AiActionStatus.COMPLETED;
      action.resultSummary = resultSummary;
    } catch (err) {
      action.status = AiActionStatus.FAILED;
      action.errorMessage = err instanceof Error ? err.message : "Unknown error executing action";
      this.logger.error(`AiAction ${action.id} (${action.actionType}) failed: ${action.errorMessage}`);
    }
    await this.actions.save(action);
  }

  @OnWorkerEvent("completed")
  onCompleted(): void {
    void this.metrics.increment(AI_ACTIONS_QUEUE, "completed");
  }

  @OnWorkerEvent("failed")
  onFailed(job: Job<AiActionJob> | undefined, error: Error): void {
    void this.metrics.increment(AI_ACTIONS_QUEUE, "failed");
    this.logger.error(`Job ${job?.id} failed at the queue level: ${error.message}`);
  }
}
