import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { In, Repository } from "typeorm";
import { AppConfig } from "../config/configuration";
import { Family } from "../database/entities/family.entity";
import { FamilyMember, FamilyRole } from "../database/entities/family-member.entity";
import { FamilyInvitation, InvitationStatus } from "../database/entities/family-invitation.entity";
import { User } from "../database/entities/user.entity";
import { NotificationType } from "../database/entities/notification.entity";
import { NotificationsService } from "../notifications/notifications.service";
import { AuditService } from "../audit/audit.service";
import { CacheService } from "../common/cache.service";
import { RequestContext } from "../common/request-context";
import { maskEmail } from "../common/email.util";

@Injectable()
export class FamiliesService {
  constructor(
    @InjectRepository(Family) private readonly families: Repository<Family>,
    @InjectRepository(FamilyMember) private readonly members: Repository<FamilyMember>,
    @InjectRepository(FamilyInvitation) private readonly invitations: Repository<FamilyInvitation>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly cache: CacheService
  ) {}

  private listKey(userId: string): string {
    return `families:list:${userId}`;
  }
  private detailKey(familyId: string): string {
    return `families:detail:${familyId}`;
  }
  private membersKey(familyId: string): string {
    return `families:members:${familyId}`;
  }

  async listForUser(userId: string): Promise<Family[]> {
    return this.cache.getOrSet(this.listKey(userId), async () => {
      const memberships = await this.members.find({ where: { userId } });
      if (memberships.length === 0) return [];
      // Local Onboarding + Family + Demo Data Phase (2026-08-23): explicit
      // ordering, was an unordered findBy(). Multi-family-per-user isn't the
      // normal case going forward (every new user gets exactly one via
      // AuthService.createUserWithDefaultFamily), but this dev DB was found
      // to already have pre-existing duplicate rows for one seeded demo
      // account — without an ORDER BY, Web's useCurrentFamily() (which
      // always takes families[0]) could inconsistently show a different one
      // on every request. createdAt ASC picks the same (oldest) family
      // every time; §15 (Slice 01 simplification: "uses the user's first
      // family") already assumed a stable order, this just makes that
      // guarantee real for any account with more than one.
      return this.families.find({ where: { id: In(memberships.map((m) => m.familyId)) }, order: { createdAt: "ASC" } });
    });
  }

  async create(userId: string, name: string, ctx: RequestContext): Promise<Family> {
    const family = await this.families.save(this.families.create({ name, ownerId: userId }));
    await this.members.save(this.members.create({ familyId: family.id, userId, role: FamilyRole.OWNER }));
    await this.cache.invalidate(this.listKey(userId));
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "FAMILY_CREATE",
      resourceType: "family",
      resourceId: family.id,
      familyId: family.id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return family;
  }

  async getById(familyId: string): Promise<Family> {
    return this.cache.getOrSet(this.detailKey(familyId), async () => {
      const family = await this.families.findOne({ where: { id: familyId } });
      if (!family) throw new NotFoundException("Family not found");
      return family;
    });
  }

  /** Owner-only per C13 — enforced by FamilyRoleGuard(OWNER) at the controller. */
  async update(familyId: string, name: string, ctx: RequestContext): Promise<Family> {
    const family = await this.families.findOne({ where: { id: familyId } });
    if (!family) throw new NotFoundException("Family not found");
    family.name = name;
    const saved = await this.families.save(family);
    // Phase 5 (Family Management): live-caught — this only invalidated
    // detailKey, so the acting user's own `GET /families` (list) response —
    // what useCurrentFamily()/Family Settings/the Family page header all
    // actually read the name from, not the detail endpoint — kept serving
    // the pre-rename name for up to cacheTtlSeconds (30s), even to the
    // person who had just renamed it. delete() already invalidates both
    // keys for exactly this reason (see its own comment on the same,
    // documented, accepted trade-off for *other* members); update() had
    // simply never been given the same fix. Other members' cached lists
    // still self-heal within the TTL — unchanged, same accepted trade-off.
    await this.cache.invalidateMany([this.detailKey(familyId), this.listKey(ctx.userId)]);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "FAMILY_UPDATE",
      resourceType: "family",
      resourceId: familyId,
      familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { name },
    });
    return saved;
  }

  /**
   * Owner-only per C13 — enforced by FamilyRoleGuard(OWNER) at the controller.
   * Only the acting user's own `families:list` cache entry is invalidated
   * directly (no reverse index of "which users have this family cached"
   * exists); other members' cached lists self-heal within `cacheTtlSeconds`
   * — an accepted, documented trade-off given the short TTL (§13).
   */
  async delete(familyId: string, ctx: RequestContext): Promise<void> {
    const family = await this.families.findOne({ where: { id: familyId } });
    if (!family) throw new NotFoundException("Family not found");
    await this.families.softDelete(familyId);
    await this.cache.invalidateMany([this.detailKey(familyId), this.listKey(ctx.userId)]);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "FAMILY_DELETE",
      resourceType: "family",
      resourceId: familyId,
      familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
  }

  async listMembers(familyId: string): Promise<Array<FamilyMember & { displayName: string | null; phone: string }>> {
    return this.cache.getOrSet(this.membersKey(familyId), async () => {
      const rows = await this.members.find({ where: { familyId } });
      const users = await this.users.findBy({ id: In(rows.map((r) => r.userId)) });
      const byId = new Map(users.map((u) => [u.id, u]));
      return rows.map((r) => ({ ...r, displayName: byId.get(r.userId)?.displayName ?? null, phone: byId.get(r.userId)?.phone ?? "" }));
    });
  }

  /**
   * C7/C14 matrix: OWNER may change MEMBER or ADMIN role; ADMIN may only
   * change a MEMBER's role (never another ADMIN's or the OWNER's). Enforced
   * here because it depends on the *target* member's current role, which
   * FamilyRoleGuard (checking only the actor's role) cannot see.
   */
  async updateMemberRole(familyId: string, actorRole: FamilyRole, targetMemberId: string, newRole: FamilyRole, ctx: RequestContext): Promise<FamilyMember> {
    const target = await this.members.findOne({ where: { id: targetMemberId, familyId } });
    if (!target) throw new NotFoundException("Member not found");
    if (target.role === FamilyRole.OWNER) {
      throw new ForbiddenException("Cannot change the OWNER's role");
    }
    if (actorRole === FamilyRole.ADMIN && target.role !== FamilyRole.MEMBER) {
      throw new ForbiddenException("ADMIN may only change a MEMBER's role");
    }
    if (newRole === FamilyRole.OWNER) {
      throw new BadRequestException("Cannot promote a member to OWNER via this endpoint");
    }
    const previousRole = target.role;
    target.role = newRole;
    const saved = await this.members.save(target);
    await this.cache.invalidate(this.membersKey(familyId));
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "FAMILY_MEMBER_ROLE_UPDATE",
      resourceType: "family_member",
      resourceId: target.id,
      familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { targetUserId: target.userId, previousRole, newRole },
    });
    return saved;
  }

  /** C7/C14: OWNER may remove MEMBER or ADMIN; ADMIN may only remove MEMBER. */
  async removeMember(familyId: string, actorRole: FamilyRole, targetMemberId: string, ctx: RequestContext): Promise<void> {
    const target = await this.members.findOne({ where: { id: targetMemberId, familyId } });
    if (!target) throw new NotFoundException("Member not found");
    if (target.role === FamilyRole.OWNER) {
      throw new ForbiddenException("Cannot remove the OWNER");
    }
    if (actorRole === FamilyRole.ADMIN && target.role !== FamilyRole.MEMBER) {
      throw new ForbiddenException("ADMIN may only remove a MEMBER");
    }
    await this.members.delete(target.id);
    await this.cache.invalidateMany([this.membersKey(familyId), this.listKey(target.userId)]);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "FAMILY_MEMBER_REMOVE",
      resourceType: "family_member",
      resourceId: target.id,
      familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { targetUserId: target.userId, role: target.role },
    });
  }

  /**
   * C12: expiry duration comes from config.invitationExpirySeconds only —
   * never a hardcoded business value. C10: OWNER/ADMIN only (enforced by
   * FamilyRoleGuard at the controller).
   *
   * P0 (ARCHITECTURE.md Revision 4 §D2, IMPLEMENTATION_PLAN.md W2-3): `phone`
   * widened to `string | undefined` and a new optional `email` 5th
   * parameter added — a deliberately backward-compatible, positional-only
   * widening so `families.service.spec.ts`'s frozen
   * `service.invite(familyId, "inviter-1", "+84900000000", ctx)` call still
   * compiles and passes unmodified (a real string literal remains assignable
   * to `string | undefined`). `invite()`'s existing phone-match notification
   * path (§D1/§G.2) is left functionally unmodified — still phone-only,
   * never extended to match by email — but is now guarded by `if (phone)`
   * since phone can genuinely be absent for an email-only invite; without
   * the guard, an unconditional `{ where: { phone } }` would pass
   * `phone: undefined` to TypeORM, which is not the same as "no such phone".
   */
  async invite(
    familyId: string,
    invitedBy: string,
    phone: string | undefined,
    ctx: RequestContext,
    email?: string
  ): Promise<FamilyInvitation> {
    const expirySeconds = this.config.get("invitationExpirySeconds", { infer: true });
    const invitation = this.invitations.create({
      familyId,
      invitedBy,
      phone: phone ?? null,
      email: email ?? null,
      token: randomUUID(),
      status: InvitationStatus.PENDING,
      expiresAt: new Date(Date.now() + expirySeconds * 1000),
      usedAt: null,
    });
    const saved = await this.invitations.save(invitation);

    if (phone) {
      const invitee = await this.users.findOne({ where: { phone } });
      if (invitee) {
        const family = await this.getById(familyId);
        await this.notifications.enqueue({
          dedupeKey: `family-invitation:${saved.id}`,
          userId: invitee.id,
          familyId,
          type: NotificationType.FAMILY_INVITATION,
          title: `You were invited to join ${family.name}`,
        });
      }
    }
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "FAMILY_INVITE",
      resourceType: "family_invitation",
      resourceId: saved.id,
      familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { invitedPhoneLastFour: phone ? phone.slice(-4) : null, invitedEmailMasked: email ? maskEmail(email) : null },
    });
    return saved;
  }

  async acceptInvitation(token: string, userId: string): Promise<FamilyMember> {
    const invitation = await this.invitations.findOne({ where: { token } });
    if (!invitation) throw new NotFoundException("Invitation not found");
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new ConflictException("Invitation is no longer pending");
    }
    if (invitation.expiresAt.getTime() < Date.now()) {
      invitation.status = InvitationStatus.EXPIRED;
      await this.invitations.save(invitation);
      throw new ConflictException("Invitation has expired");
    }
    invitation.status = InvitationStatus.ACCEPTED;
    invitation.usedAt = new Date();
    await this.invitations.save(invitation);

    const existing = await this.members.findOne({ where: { familyId: invitation.familyId, userId } });
    if (existing) return existing;
    const saved = await this.members.save(this.members.create({ familyId: invitation.familyId, userId, role: FamilyRole.MEMBER }));
    await this.cache.invalidateMany([this.membersKey(invitation.familyId), this.listKey(userId)]);
    return saved;
  }
}
