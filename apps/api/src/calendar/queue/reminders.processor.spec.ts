import { RemindersProcessor } from "./reminders.processor";
import { NotificationType } from "../../database/entities/notification.entity";

describe("RemindersProcessor", () => {
  let processor: RemindersProcessor;
  let notifications: any;
  let metrics: any;

  beforeEach(() => {
    notifications = { enqueue: jest.fn() };
    metrics = { increment: jest.fn() };
    processor = new RemindersProcessor(notifications, metrics);
  });

  it("enqueues one notification per recipient with a per-recipient dedupe key", async () => {
    await processor.process({
      data: {
        eventId: "event-1",
        familyId: "family-1",
        title: "Họp gia đình",
        startAt: new Date().toISOString(),
        recipientUserIds: ["u-1", "u-2"],
      },
    } as any);

    expect(notifications.enqueue).toHaveBeenCalledTimes(2);
    expect(notifications.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ dedupeKey: "event-reminder:event-1:u-1", userId: "u-1", type: NotificationType.CALENDAR_REMINDER })
    );
    expect(notifications.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ dedupeKey: "event-reminder:event-1:u-2", userId: "u-2", type: NotificationType.CALENDAR_REMINDER })
    );
  });

  it("enqueues nothing when there are no recipients", async () => {
    await processor.process({
      data: { eventId: "event-1", familyId: "family-1", title: "Test", startAt: new Date().toISOString(), recipientUserIds: [] },
    } as any);
    expect(notifications.enqueue).not.toHaveBeenCalled();
  });

  it("increments the completed metrics counter", () => {
    processor.onCompleted();
    expect(metrics.increment).toHaveBeenCalledWith("reminders", "completed");
  });

  it("increments the failed metrics counter once attempts are exhausted", () => {
    const failedJob = { id: "j-1", attemptsMade: 3, opts: { attempts: 3 } } as any;
    processor.onFailed(failedJob, new Error("boom"));
    expect(metrics.increment).toHaveBeenCalledWith("reminders", "failed");
  });
});
