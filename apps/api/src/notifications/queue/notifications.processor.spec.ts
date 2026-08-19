import { QueryFailedError } from "typeorm";
import { NotificationsProcessor } from "./notifications.processor";
import { NotificationType } from "../../database/entities/notification.entity";

function uniqueViolation(): QueryFailedError {
  return new QueryFailedError("INSERT INTO notifications ...", [], { code: "23505", toString: () => "duplicate key value violates unique constraint" } as any);
}

describe("NotificationsProcessor (§14: idempotency, safe to run twice/concurrently)", () => {
  let notifications: any;
  let metrics: any;
  let processor: NotificationsProcessor;

  const job = { data: { dedupeKey: "task-completed:t-1", userId: "u-1", type: NotificationType.TASK_COMPLETED, title: "Done" } } as any;

  beforeEach(() => {
    notifications = { findOne: jest.fn(), save: jest.fn(), create: jest.fn((x: unknown) => x) };
    metrics = { increment: jest.fn() };
    processor = new NotificationsProcessor(notifications, metrics);
  });

  it("delivers once when the dedupeKey has never been seen", async () => {
    notifications.findOne.mockResolvedValue(null);
    notifications.save.mockResolvedValue({ id: "n-1" });
    await processor.process(job);
    expect(notifications.save).toHaveBeenCalledTimes(1);
  });

  it("skips delivery (sequential retry path) when the pre-check finds an existing row for the dedupeKey", async () => {
    notifications.findOne.mockResolvedValue({ id: "n-1", dedupeKey: job.data.dedupeKey });
    await processor.process(job);
    expect(notifications.save).not.toHaveBeenCalled();
  });

  it("treats a concurrent-race unique_violation as a successful no-op, not a job failure", async () => {
    // Simulates two workers racing: both pass the findOne pre-check (neither
    // sees the other's row yet), then the DB's unique index on dedupe_key
    // rejects the second INSERT. This must resolve, not throw — otherwise
    // BullMQ would mark the job failed/retry it unnecessarily.
    notifications.findOne.mockResolvedValue(null);
    notifications.save.mockRejectedValue(uniqueViolation());
    await expect(processor.process(job)).resolves.toBeUndefined();
  });

  it("re-throws a genuine (non-unique-violation) database error so BullMQ retries it", async () => {
    notifications.findOne.mockResolvedValue(null);
    notifications.save.mockRejectedValue(new Error("connection reset"));
    await expect(processor.process(job)).rejects.toThrow("connection reset");
  });

  it("increments the completed counter on a successful job", () => {
    processor.onCompleted();
    expect(metrics.increment).toHaveBeenCalledWith("notifications", "completed");
  });

  it("increments the failed counter (not retried) once attempts are exhausted", () => {
    const failedJob = { id: "j-1", attemptsMade: 5, opts: { attempts: 5 } } as any;
    processor.onFailed(failedJob, new Error("boom"));
    expect(metrics.increment).toHaveBeenCalledWith("notifications", "failed");
  });

  it("increments the retried counter when more attempts remain", () => {
    const failedJob = { id: "j-1", attemptsMade: 2, opts: { attempts: 5 } } as any;
    processor.onFailed(failedJob, new Error("boom"));
    expect(metrics.increment).toHaveBeenCalledWith("notifications", "retried");
  });
});
