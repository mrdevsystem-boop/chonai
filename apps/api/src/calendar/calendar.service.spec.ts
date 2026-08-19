import { ForbiddenException } from "@nestjs/common";
import { CalendarService } from "./calendar.service";
import { RequestContext } from "../common/request-context";

describe("CalendarService", () => {
  let service: CalendarService;
  let events: any;
  let eventMembers: any;
  let familyMembers: any;
  let remindersQueue: any;
  let config: any;
  let audit: any;
  let cache: any;

  const familyId = "family-1";
  const userId = "user-1";
  const ctx: RequestContext = { userId, requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    events = {
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: "event-1", ...x })),
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
      delete: jest.fn(),
    };
    eventMembers = {
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => x),
      find: jest.fn(async () => []),
      delete: jest.fn(),
    };
    familyMembers = { findOne: jest.fn(async () => ({ id: "m-1", familyId, userId, role: "MEMBER" })) };
    remindersQueue = { add: jest.fn(), remove: jest.fn(async () => undefined) };
    config = { get: jest.fn(() => 30) };
    audit = { record: jest.fn() };
    cache = { getOrSet: jest.fn((_key: string, loader: () => Promise<unknown>) => loader()), invalidate: jest.fn(), invalidateMany: jest.fn() };
    service = new CalendarService(events, eventMembers, familyMembers, remindersQueue, config, audit, cache);
  });

  it("rejects creating an event for a family the user is not a member of", async () => {
    familyMembers.findOne.mockResolvedValueOnce(null);
    await expect(
      service.create(userId, { familyId, title: "Test", startAt: new Date(Date.now() + 3600_000).toISOString() } as any, ctx)
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("creates event_members rows for each attendee", async () => {
    await service.create(
      userId,
      {
        familyId,
        title: "Họp gia đình",
        startAt: new Date(Date.now() + 3600_000).toISOString(),
        attendeeIds: ["u-2", "u-3"],
      } as any,
      ctx
    );
    expect(eventMembers.save).toHaveBeenCalledWith([
      { eventId: "event-1", userId: "u-2" },
      { eventId: "event-1", userId: "u-3" },
    ]);
  });

  it("schedules a reminder job when the event is far enough in the future", async () => {
    const startAt = new Date(Date.now() + 3600_000).toISOString(); // 1h from now, lead time is 30 min
    await service.create(userId, { familyId, title: "Test", startAt, attendeeIds: ["u-2"] } as any, ctx);
    expect(remindersQueue.add).toHaveBeenCalledWith(
      "remind",
      expect.objectContaining({ recipientUserIds: ["u-2"] }),
      expect.objectContaining({ jobId: "reminder-event-1" })
    );
  });

  it("does not schedule a reminder for an event whose reminder time has already passed", async () => {
    const startAt = new Date(Date.now() + 60_000).toISOString(); // 1 min from now, lead time is 30 min -> already past
    await service.create(userId, { familyId, title: "Test", startAt } as any, ctx);
    expect(remindersQueue.add).not.toHaveBeenCalled();
  });

  it("writes a CALENDAR_EVENT_CREATE audit row and invalidates the family's list cache", async () => {
    await service.create(userId, { familyId, title: "Test", startAt: new Date(Date.now() + 3600_000).toISOString() } as any, ctx);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CALENDAR_EVENT_CREATE", resourceId: "event-1", familyId }));
    expect(cache.invalidate).toHaveBeenCalledWith(`calendar:list:${familyId}`);
  });

  it("cancels the scheduled reminder job on delete and writes CALENDAR_EVENT_DELETE", async () => {
    events.findOne.mockResolvedValue({ id: "event-1", familyId, startAt: new Date() });
    await service.delete(userId, "event-1", ctx);
    expect(remindersQueue.remove).toHaveBeenCalledWith("reminder-event-1");
    expect(events.delete).toHaveBeenCalledWith("event-1");
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CALENDAR_EVENT_DELETE", resourceId: "event-1" }));
  });

  it("getById returns the event with its attendee ids", async () => {
    events.findOne.mockResolvedValue({ id: "event-1", familyId, title: "Test" });
    eventMembers.find.mockResolvedValue([{ userId: "u-2" }, { userId: "u-3" }]);
    const result = await service.getById(userId, "event-1");
    expect(result.attendeeIds).toEqual(["u-2", "u-3"]);
  });

  it("update writes CALENDAR_EVENT_UPDATE", async () => {
    events.findOne.mockResolvedValue({ id: "event-1", familyId, title: "Old", startAt: new Date(Date.now() + 3600_000) });
    await service.update(userId, "event-1", { title: "New" } as any, ctx);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CALENDAR_EVENT_UPDATE", resourceId: "event-1" }));
  });
});
