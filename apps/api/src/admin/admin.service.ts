import { Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { AppConfig } from "../config/configuration";
import { User } from "../database/entities/user.entity";
import { Family } from "../database/entities/family.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { Task, TaskStatus } from "../database/entities/task.entity";
import { CalendarEvent } from "../database/entities/calendar-event.entity";
import { EventMember } from "../database/entities/event-member.entity";
import { Checklist } from "../database/entities/checklist.entity";
import { ChecklistItem } from "../database/entities/checklist-item.entity";
import { ShoppingList } from "../database/entities/shopping-list.entity";
import { ShoppingItem } from "../database/entities/shopping-item.entity";
import { AuditLog } from "../database/entities/audit-log.entity";
import { AiAction } from "../database/entities/ai-action.entity";
import { Notification } from "../database/entities/notification.entity";
import { AuditService } from "../audit/audit.service";
import { AuthService, toPublicUser, type PublicUser } from "../auth/auth.service";
import { RateLimitService } from "../common/rate-limit.service";
import { TooManyRequestsException } from "../common/exceptions/too-many-requests.exception";
import { UserHasNoEmailException } from "./exceptions/user-has-no-email.exception";

export interface AuditLogListQuery {
  action?: string;
  resourceType?: string;
  familyId?: string;
  limit?: number;
}

/** Admin Web.dc.html `tasks` screen: `GET /admin/tasks?status=&familyId=`. */
export interface TaskListQuery {
  status?: TaskStatus;
  familyId?: string;
}

export interface AdminRequestContext {
  adminUserId: string;
  requestId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Read-only for MVP (C16) — no update/delete method exists here for User or
 * Family on purpose. Every read below writes a `*_VIEW` audit_logs row
 * (C17), per FINAL_AI_CODING_HANDOFF.md §32: "since Users/Families admin
 * views are read-only, most admin audit entries will be *_VIEW actions."
 *
 * One narrow, explicit exception (feature: admin-user-password-reset):
 * `triggerPasswordReset` below. It does not mutate a User's `passwordHash`
 * or handle a token itself — it only calls the existing
 * `AuthService.forgotPassword`, the exact same trigger a user could already
 * call on themselves. Users/Families remain read-only in every other
 * respect.
 */
@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Family) private readonly families: Repository<Family>,
    @InjectRepository(FamilyMember) private readonly members: Repository<FamilyMember>,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
    @InjectRepository(CalendarEvent) private readonly calendarEvents: Repository<CalendarEvent>,
    @InjectRepository(EventMember) private readonly eventMembers: Repository<EventMember>,
    @InjectRepository(Checklist) private readonly checklists: Repository<Checklist>,
    @InjectRepository(ChecklistItem) private readonly checklistItems: Repository<ChecklistItem>,
    @InjectRepository(ShoppingList) private readonly shoppingLists: Repository<ShoppingList>,
    @InjectRepository(ShoppingItem) private readonly shoppingItems: Repository<ShoppingItem>,
    @InjectRepository(AuditLog) private readonly auditLogs: Repository<AuditLog>,
    @InjectRepository(AiAction) private readonly aiActions: Repository<AiAction>,
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    private readonly audit: AuditService,
    private readonly authService: AuthService,
    private readonly rateLimit: RateLimitService,
    private readonly config: ConfigService<AppConfig, true>
  ) {}

  async dashboardSummary(ctx: AdminRequestContext) {
    const [userCount, familyCount, taskCount] = await Promise.all([
      this.users.count(),
      this.families.count(),
      this.tasks.count(),
    ]);
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_DASHBOARD_VIEW",
      resourceType: "dashboard",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return { userCount, familyCount, taskCount };
  }

  /**
   * Security fix (2026-09-14): previously returned the raw `User[]`
   * entities, leaking `passwordHash` to any authenticated Admin caller.
   * Uses the shared `AuthService.toPublicUser`/`PublicUser` exclusion
   * pattern (same fix already applied to `UsersService.updateMe`).
   */
  async listUsers(ctx: AdminRequestContext): Promise<PublicUser[]> {
    const users = await this.users.find({ order: { createdAt: "DESC" } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_USERS_LIST_VIEW",
      resourceType: "user",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return users.map(toPublicUser);
  }

  /**
   * Phase 7 (Admin cross-navigation): `Admin Web.dc.html#userDetail` names
   * `nav:["→ Family Detail"]` / `actions_vi:["Nhấp gia đình để mở Family
   * Detail"]` — the response previously carried no family data at all, so
   * the frontend had nothing to link. Read-only enrichment (no schema
   * change): same `family_members` → `families` two-step lookup already
   * used by `FamiliesService.listForUser()`.
   *
   * Security fix (2026-09-14): previously returned the raw `User` entity
   * spread, leaking `passwordHash`. Applies the same `toPublicUser` fix as
   * `listUsers` above, while leaving the appended `families` field intact.
   */
  async getUser(ctx: AdminRequestContext, id: string): Promise<PublicUser & { families: Array<{ id: string; name: string }> }> {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException("User not found");
    const memberships = await this.members.find({ where: { userId: id } });
    const families =
      memberships.length > 0 ? await this.families.find({ where: { id: In(memberships.map((m) => m.familyId)) } }) : [];
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_USER_VIEW",
      resourceType: "user",
      resourceId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return { ...toPublicUser(user), families: families.map((f) => ({ id: f.id, name: f.name })) };
  }

  async listFamilies(ctx: AdminRequestContext): Promise<Family[]> {
    const families = await this.families.find({ order: { createdAt: "DESC" } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_FAMILIES_LIST_VIEW",
      resourceType: "family",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return families;
  }

  /**
   * Phase 7 (Admin cross-navigation): `Admin Web.dc.html#familyDetail` names
   * `actions_vi:["Nhấp thành viên để mở User Detail"]` — members previously
   * carried only `{id, familyId, userId, role}`, no display name, so the
   * list rendered role text only with nothing to click. Read-only
   * enrichment, byte-identical pattern to `FamiliesService.listMembers()`
   * (the customer-facing equivalent) — no schema change.
   */
  async getFamily(
    ctx: AdminRequestContext,
    id: string
  ): Promise<Family & { members: Array<FamilyMember & { displayName: string | null; phone: string }> }> {
    const family = await this.families.findOne({ where: { id } });
    if (!family) throw new NotFoundException("Family not found");
    const members = await this.members.find({ where: { familyId: id } });
    const memberUsers = await this.users.findBy({ id: In(members.map((m) => m.userId)) });
    const byId = new Map(memberUsers.map((u) => [u.id, u]));
    const enrichedMembers = members.map((m) => ({
      ...m,
      displayName: byId.get(m.userId)?.displayName ?? null,
      phone: byId.get(m.userId)?.phone ?? "",
    }));
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_FAMILY_VIEW",
      resourceType: "family",
      resourceId: id,
      familyId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return { ...family, members: enrichedMembers };
  }

  async listCalendarEvents(ctx: AdminRequestContext): Promise<CalendarEvent[]> {
    const events = await this.calendarEvents.find({ order: { startAt: "DESC" } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_CALENDAR_LIST_VIEW",
      resourceType: "calendar_event",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return events;
  }

  async getCalendarEvent(ctx: AdminRequestContext, id: string): Promise<CalendarEvent & { attendeeIds: string[] }> {
    const event = await this.calendarEvents.findOne({ where: { id } });
    if (!event) throw new NotFoundException("Event not found");
    const attendees = await this.eventMembers.find({ where: { eventId: id } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_CALENDAR_VIEW",
      resourceType: "calendar_event",
      resourceId: id,
      familyId: event.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return { ...event, attendeeIds: attendees.map((a) => a.userId) };
  }

  /**
   * Admin Web.dc.html `tasks` screen (nav.tasks). `status`/`familyId` are the
   * two filters the mockup's own `actions_vi`/`api` fields name ("Lọc theo
   * trạng thái/gia đình" / `GET /admin/tasks?status=&familyId=`) — same
   * optional-query-param shape as `listAuditLogs` above.
   */
  async listTasks(ctx: AdminRequestContext, query: TaskListQuery): Promise<Task[]> {
    const qb = this.tasks.createQueryBuilder("task").orderBy("task.createdAt", "DESC");
    if (query.status) qb.andWhere("task.status = :status", { status: query.status });
    if (query.familyId) qb.andWhere("task.familyId = :familyId", { familyId: query.familyId });
    const tasks = await qb.getMany();
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_TASKS_LIST_VIEW",
      resourceType: "task",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return tasks;
  }

  /**
   * Phase 7 (Admin cross-navigation): `Admin Web.dc.html#taskDetail` names
   * `nav:["→ Family Detail"]` / `actions_vi:["Nhấp gia đình để mở Family
   * Detail"]` — `familyId` was already present (enough to build the link),
   * but the family's own name was not, so the frontend rendered a
   * truncated raw UUID instead of a real label. One extra read, no schema
   * change.
   */
  async getTask(ctx: AdminRequestContext, id: string): Promise<Task & { familyName: string | null }> {
    const task = await this.tasks.findOne({ where: { id } });
    if (!task) throw new NotFoundException("Task not found");
    const family = await this.families.findOne({ where: { id: task.familyId } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_TASK_VIEW",
      resourceType: "task",
      resourceId: id,
      familyId: task.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return { ...task, familyName: family?.name ?? null };
  }

  async listChecklists(ctx: AdminRequestContext): Promise<Checklist[]> {
    const checklists = await this.checklists.find({ order: { createdAt: "DESC" } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_CHECKLISTS_LIST_VIEW",
      resourceType: "checklist",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return checklists;
  }

  async getChecklist(ctx: AdminRequestContext, id: string): Promise<Checklist & { items: ChecklistItem[] }> {
    const checklist = await this.checklists.findOne({ where: { id } });
    if (!checklist) throw new NotFoundException("Checklist not found");
    const items = await this.checklistItems.find({ where: { checklistId: id }, order: { position: "ASC" } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_CHECKLIST_VIEW",
      resourceType: "checklist",
      resourceId: id,
      familyId: checklist.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return { ...checklist, items };
  }

  async listShoppingLists(ctx: AdminRequestContext): Promise<ShoppingList[]> {
    const lists = await this.shoppingLists.find({ order: { createdAt: "DESC" } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_SHOPPING_LIST_VIEW",
      resourceType: "shopping_list",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return lists;
  }

  async getShoppingList(ctx: AdminRequestContext, id: string): Promise<ShoppingList & { items: ShoppingItem[] }> {
    const list = await this.shoppingLists.findOne({ where: { id } });
    if (!list) throw new NotFoundException("Shopping list not found");
    const items = await this.shoppingItems.find({ where: { shoppingListId: id }, order: { createdAt: "ASC" } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_SHOPPING_VIEW",
      resourceType: "shopping_list",
      resourceId: id,
      familyId: list.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return { ...list, items };
  }

  /**
   * C17/§32: search/filter, read-only, no edit/delete surface — matches the
   * `auditLogs` screen (SearchInput component). No canonical doc specifies
   * exact query params, so `action`/`resourceType`/`familyId` (the fields a
   * human would actually search by) plus a bounded `limit` (default/max 200,
   * since audit_logs is append-only and can grow large) are a delegated
   * implementation choice — Appendix F, not a product decision.
   */
  async listAuditLogs(ctx: AdminRequestContext, query: AuditLogListQuery): Promise<AuditLog[]> {
    const qb = this.auditLogs.createQueryBuilder("log").orderBy("log.createdAt", "DESC");
    if (query.action) qb.andWhere("log.action = :action", { action: query.action });
    if (query.resourceType) qb.andWhere("log.resourceType = :resourceType", { resourceType: query.resourceType });
    if (query.familyId) qb.andWhere("log.familyId = :familyId", { familyId: query.familyId });
    qb.take(Math.min(query.limit ?? 100, 200));
    const logs = await qb.getMany();
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_AUDIT_LOGS_LIST_VIEW",
      resourceType: "audit_log",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return logs;
  }

  async getAuditLog(ctx: AdminRequestContext, id: string): Promise<AuditLog> {
    const log = await this.auditLogs.findOne({ where: { id } });
    if (!log) throw new NotFoundException("Audit log not found");
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_AUDIT_LOG_VIEW",
      resourceType: "audit_log",
      resourceId: id,
      familyId: log.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return log;
  }

  /**
   * C15 / CHONAI_DESIGN_TO_CODE_PACKAGE.md row 17-18 ("ai" Admin screens):
   * "PLATFORM_VIEWER+; no raw conversation/model-provider exposure." The
   * `AiAction` entity itself never stores the LLM's raw prompt/response or
   * conversation messages (those live only in `ai_conversations`/
   * `ai_messages`, which this method does not touch), so returning the
   * action as-is already satisfies that constraint without extra filtering.
   */
  async listAiActions(ctx: AdminRequestContext): Promise<AiAction[]> {
    const actions = await this.aiActions.find({ order: { createdAt: "DESC" }, take: 200 });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_AI_ACTIONS_LIST_VIEW",
      resourceType: "ai_action",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return actions;
  }

  async getAiAction(ctx: AdminRequestContext, id: string): Promise<AiAction> {
    const action = await this.aiActions.findOne({ where: { id } });
    if (!action) throw new NotFoundException("AI action not found");
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_AI_ACTION_VIEW",
      resourceType: "ai_action",
      resourceId: id,
      familyId: action.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return action;
  }

  /**
   * Admin Web.dc.html `notifications` screen — `GET /admin/notifications`,
   * platform-wide, read-only. The mockup's own action list also names
   * "Đánh dấu đã đọc tất cả" bound to `PATCH /notifications/read-all", but
   * that literal endpoint is the *consumer* notifications route
   * (`NotificationsController.markAllRead`, scoped to the calling user's own
   * `userId` under `JwtAuthGuard`) — not an admin-authenticated, namespace
   * `/admin/*` mutation, and IMPLEMENTATION_PLAN.md §16 states the entire
   * `/api/v1/admin/*` surface is GET-only (C15/C16). Wiring an Admin button
   * to a consumer-JWT-guarded route would not work from an admin session,
   * and no `PATCH /admin/notifications/read-all` exists in any canonical
   * source. Flagged as a source conflict (ADMIN_TASKS_NOTIFICATIONS_
   * IMPLEMENTATION_REPORT.md §9) rather than silently building a new
   * admin-mutation endpoint or misrouting to the consumer one — list/detail
   * only, same GET-only pattern as every other Admin screen.
   */
  async listNotifications(ctx: AdminRequestContext): Promise<Notification[]> {
    const notifications = await this.notifications.find({ order: { createdAt: "DESC" }, take: 200 });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_NOTIFICATIONS_LIST_VIEW",
      resourceType: "notification",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return notifications;
  }

  async getNotification(ctx: AdminRequestContext, id: string): Promise<Notification> {
    const notification = await this.notifications.findOne({ where: { id } });
    if (!notification) throw new NotFoundException("Notification not found");
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_NOTIFICATION_VIEW",
      resourceType: "notification",
      resourceId: id,
      familyId: notification.familyId ?? undefined,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return notification;
  }

  /**
   * Feature: admin-user-password-reset (ARCHITECTURE.md §C-§F). Admin
   * triggers the existing consumer `AuthService.forgotPassword` flow on a
   * target user's behalf — Option A from
   * docs/features/admin-content-management-review/REVIEW.md §3.1's review
   * (Owner decision locked 2026-09-14). Zero new token/email logic: 100% of
   * the reset mechanism (Redis key shape, TTL, "always {sent:true}"
   * anti-enumeration response) is the exact function a self-service user
   * already triggers.
   *
   * Ordering (matters for correctness, per ARCHITECTURE.md §D/§G): not-found
   * check -> no-email check -> rate-limit check -> forgotPassword call ->
   * audit write -> return. A request that can never succeed (no email) never
   * consumes the target's rate-limit budget; the audit row (asserting "an
   * email was actually queued") is only ever written on the success path,
   * never for a 404/400/429 — same convention every `*_VIEW` audit call in
   * this file already follows.
   */
  async triggerPasswordReset(ctx: AdminRequestContext, targetUserId: string): Promise<{ sent: true }> {
    const user = await this.users.findOne({ where: { id: targetUserId } });
    if (!user) throw new NotFoundException("User not found");
    if (!user.email) {
      throw new UserHasNoEmailException();
    }

    await this.enforceTriggerRateLimit(targetUserId);

    const result = await this.authService.forgotPassword(user.email); // 100% reused, unchanged

    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_USER_PASSWORD_RESET_TRIGGERED",
      resourceType: "user",
      resourceId: targetUserId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      // metadata deliberately omitted entirely (§F) — never carries the
      // target's email address, the reset token, or any derivative of
      // either (§35: never put passwords/OTPs/tokens/API keys in here).
    });

    return result; // { sent: true } — Admin never sees a token or password
  }

  /**
   * Per-target-user, not per-admin (USE_CASES.md §8): the counter is keyed
   * on the target `User.id`, shared across every calling Admin/session, so
   * an Admin cannot spam the same user's inbox even from a different
   * session or a different Admin account. Deliberately NOT
   * `MutationRateLimitGuard` — that guard keys on `req.user?.userId` (the
   * *consumer* JWT shape), which is never populated on an Admin-authenticated
   * request and would silently no-op (ARCHITECTURE.md §E). Uses the same
   * inline `RateLimitService.checkAndIncrement` pattern
   * `AuthService.requestOtp`/`AuthService.login` already use.
   */
  private async enforceTriggerRateLimit(targetUserId: string): Promise<void> {
    const limits = this.config.get("adminPasswordResetTriggerRateLimit", { infer: true });
    const result = await this.rateLimit.checkAndIncrement(
      `admin:password-reset-trigger:${targetUserId}`,
      limits.limit,
      limits.windowSeconds
    );
    if (!result.allowed) {
      throw new TooManyRequestsException(result.retryAfterSeconds);
    }
  }
}
