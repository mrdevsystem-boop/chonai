import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Queue } from "bullmq";
import { Repository } from "typeorm";
import { AppConfig } from "../config/configuration";
import { CalendarEvent } from "../database/entities/calendar-event.entity";
import { EventMember } from "../database/entities/event-member.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { AuditService } from "../audit/audit.service";
import { CacheService } from "../common/cache.service";
import { RequestContext } from "../common/request-context";
import { CreateEventDto } from "./dto/create-event.dto";
import { UpdateEventDto } from "./dto/update-event.dto";
import { REMINDERS_QUEUE } from "./queue/reminders.constants";
import { ReminderJob } from "./queue/reminders.processor";

@Injectable()
export class CalendarService {
  constructor(
    @InjectRepository(CalendarEvent) private readonly events: Repository<CalendarEvent>,
    @InjectRepository(EventMember) private readonly eventMembers: Repository<EventMember>,
    @InjectRepository(FamilyMember) private readonly familyMembers: Repository<FamilyMember>,
    @InjectQueue(REMINDERS_QUEUE) private readonly remindersQueue: Queue<ReminderJob>,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly audit: AuditService,
    private readonly cache: CacheService
  ) {}

  private async assertMembership(familyId: string, userId: string): Promise<void> {
    const membership = await this.familyMembers.findOne({ where: { familyId, userId } });
    if (!membership) throw new ForbiddenException("Not a member of this family");
  }

  private reminderJobId(eventId: string): string {
    return `reminder-${eventId}`;
  }

  private listKey(familyId: string): string {
    return `calendar:list:${familyId}`;
  }
  private detailKey(id: string): string {
    return `calendar:detail:${id}`;
  }

  /**
   * Delay is a documented technical default (configuration.ts
   * `calendarReminderLeadMinutes`), not an invented product value. Past-due
   * events (delay <= 0) simply don't get a reminder scheduled — firing a
   * "reminder" after the fact would be meaningless.
   */
  private async scheduleReminder(event: CalendarEvent, attendeeIds: string[]): Promise<void> {
    await this.remindersQueue.remove(this.reminderJobId(event.id)).catch(() => undefined);
    const leadMs = this.config.get("calendarReminderLeadMinutes", { infer: true }) * 60_000;
    const delay = event.startAt.getTime() - leadMs - Date.now();
    if (delay <= 0) return;

    const recipientUserIds = attendeeIds.length > 0 ? attendeeIds : [event.createdBy];
    await this.remindersQueue.add(
      "remind",
      { eventId: event.id, familyId: event.familyId, title: event.title, startAt: event.startAt.toISOString(), recipientUserIds },
      { jobId: this.reminderJobId(event.id), delay, removeOnComplete: true, removeOnFail: 100, attempts: 3, backoff: { type: "exponential", delay: 5000 } }
    );
  }

  /** Only the unfiltered (no `range`) list is cached — same reasoning as TasksService.list. */
  async list(userId: string, familyId: string, range?: "today"): Promise<CalendarEvent[]> {
    await this.assertMembership(familyId, userId);
    const query = () => {
      const qb = this.events.createQueryBuilder("event").where("event.familyId = :familyId", { familyId });
      if (range === "today") {
        qb.andWhere("event.startAt >= :start AND event.startAt < :end", {
          start: new Date(new Date().setHours(0, 0, 0, 0)),
          end: new Date(new Date().setHours(24, 0, 0, 0)),
        });
      }
      return qb.orderBy("event.startAt", "ASC").getMany();
    };
    if (range) return query();
    return this.cache.getOrSet(this.listKey(familyId), query);
  }

  async create(userId: string, dto: CreateEventDto, ctx: RequestContext): Promise<CalendarEvent> {
    await this.assertMembership(dto.familyId, userId);
    const event = await this.events.save(
      this.events.create({
        familyId: dto.familyId,
        title: dto.title,
        description: dto.description ?? null,
        startAt: new Date(dto.startAt),
        endAt: dto.endAt ? new Date(dto.endAt) : null,
        createdBy: userId,
      })
    );
    const attendeeIds = dto.attendeeIds ?? [];
    if (attendeeIds.length > 0) {
      await this.eventMembers.save(attendeeIds.map((attendeeId) => this.eventMembers.create({ eventId: event.id, userId: attendeeId })));
    }
    await this.scheduleReminder(event, attendeeIds);
    await this.cache.invalidate(this.listKey(event.familyId));
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "CALENDAR_EVENT_CREATE",
      resourceType: "calendar_event",
      resourceId: event.id,
      familyId: event.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return event;
  }

  async getById(userId: string, id: string): Promise<CalendarEvent & { attendeeIds: string[] }> {
    return this.cache.getOrSet(this.detailKey(id), async () => {
      const event = await this.events.findOne({ where: { id } });
      if (!event) throw new NotFoundException("Event not found");
      await this.assertMembership(event.familyId, userId);
      const members = await this.eventMembers.find({ where: { eventId: id } });
      return { ...event, attendeeIds: members.map((m) => m.userId) };
    });
  }

  async update(userId: string, id: string, dto: UpdateEventDto, ctx: RequestContext): Promise<CalendarEvent> {
    const event = await this.events.findOne({ where: { id } });
    if (!event) throw new NotFoundException("Event not found");
    await this.assertMembership(event.familyId, userId);

    Object.assign(event, {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.startAt !== undefined && { startAt: new Date(dto.startAt) }),
      ...(dto.endAt !== undefined && { endAt: new Date(dto.endAt) }),
    });
    const saved = await this.events.save(event);

    let attendeeIds: string[] | undefined;
    if (dto.attendeeIds !== undefined) {
      await this.eventMembers.delete({ eventId: id });
      if (dto.attendeeIds.length > 0) {
        await this.eventMembers.save(dto.attendeeIds.map((attendeeId) => this.eventMembers.create({ eventId: id, userId: attendeeId })));
      }
      attendeeIds = dto.attendeeIds;
    } else {
      attendeeIds = (await this.eventMembers.find({ where: { eventId: id } })).map((m) => m.userId);
    }
    await this.scheduleReminder(saved, attendeeIds);
    await this.cache.invalidateMany([this.detailKey(id), this.listKey(saved.familyId)]);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "CALENDAR_EVENT_UPDATE",
      resourceType: "calendar_event",
      resourceId: id,
      familyId: saved.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return saved;
  }

  async delete(userId: string, id: string, ctx: RequestContext): Promise<void> {
    const event = await this.events.findOne({ where: { id } });
    if (!event) throw new NotFoundException("Event not found");
    await this.assertMembership(event.familyId, userId);
    await this.remindersQueue.remove(this.reminderJobId(id)).catch(() => undefined);
    await this.events.delete(id);
    await this.cache.invalidateMany([this.detailKey(id), this.listKey(event.familyId)]);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "CALENDAR_EVENT_DELETE",
      resourceType: "calendar_event",
      resourceId: id,
      familyId: event.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
  }
}
