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

@Injectable()
export class FamiliesService {
  constructor(
    @InjectRepository(Family) private readonly families: Repository<Family>,
    @InjectRepository(FamilyMember) private readonly members: Repository<FamilyMember>,
    @InjectRepository(FamilyInvitation) private readonly invitations: Repository<FamilyInvitation>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly notifications: NotificationsService
  ) {}

  async listForUser(userId: string): Promise<Family[]> {
    const memberships = await this.members.find({ where: { userId } });
    if (memberships.length === 0) return [];
    return this.families.findBy({ id: In(memberships.map((m) => m.familyId)) });
  }

  async create(userId: string, name: string): Promise<Family> {
    const family = await this.families.save(this.families.create({ name, ownerId: userId }));
    await this.members.save(this.members.create({ familyId: family.id, userId, role: FamilyRole.OWNER }));
    return family;
  }

  async getById(familyId: string): Promise<Family> {
    const family = await this.families.findOne({ where: { id: familyId } });
    if (!family) throw new NotFoundException("Family not found");
    return family;
  }

  /** Owner-only per C13 — enforced by FamilyRoleGuard(OWNER) at the controller. */
  async update(familyId: string, name: string): Promise<Family> {
    const family = await this.getById(familyId);
    family.name = name;
    return this.families.save(family);
  }

  /** Owner-only per C13 — enforced by FamilyRoleGuard(OWNER) at the controller. */
  async delete(familyId: string): Promise<void> {
    await this.getById(familyId);
    await this.families.softDelete(familyId);
  }

  async listMembers(familyId: string): Promise<Array<FamilyMember & { displayName: string | null; phone: string }>> {
    const rows = await this.members.find({ where: { familyId } });
    const users = await this.users.findBy({ id: In(rows.map((r) => r.userId)) });
    const byId = new Map(users.map((u) => [u.id, u]));
    return rows.map((r) => ({ ...r, displayName: byId.get(r.userId)?.displayName ?? null, phone: byId.get(r.userId)?.phone ?? "" }));
  }

  /**
   * C7/C14 matrix: OWNER may change MEMBER or ADMIN role; ADMIN may only
   * change a MEMBER's role (never another ADMIN's or the OWNER's). Enforced
   * here because it depends on the *target* member's current role, which
   * FamilyRoleGuard (checking only the actor's role) cannot see.
   */
  async updateMemberRole(familyId: string, actorRole: FamilyRole, targetMemberId: string, newRole: FamilyRole): Promise<FamilyMember> {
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
    target.role = newRole;
    return this.members.save(target);
  }

  /** C7/C14: OWNER may remove MEMBER or ADMIN; ADMIN may only remove MEMBER. */
  async removeMember(familyId: string, actorRole: FamilyRole, targetMemberId: string): Promise<void> {
    const target = await this.members.findOne({ where: { id: targetMemberId, familyId } });
    if (!target) throw new NotFoundException("Member not found");
    if (target.role === FamilyRole.OWNER) {
      throw new ForbiddenException("Cannot remove the OWNER");
    }
    if (actorRole === FamilyRole.ADMIN && target.role !== FamilyRole.MEMBER) {
      throw new ForbiddenException("ADMIN may only remove a MEMBER");
    }
    await this.members.delete(target.id);
  }

  /**
   * C12: expiry duration comes from config.invitationExpirySeconds only —
   * never a hardcoded business value. C10: OWNER/ADMIN only (enforced by
   * FamilyRoleGuard at the controller).
   */
  async invite(familyId: string, invitedBy: string, phone: string): Promise<FamilyInvitation> {
    const expirySeconds = this.config.get("invitationExpirySeconds", { infer: true });
    const invitation = this.invitations.create({
      familyId,
      invitedBy,
      phone,
      token: randomUUID(),
      status: InvitationStatus.PENDING,
      expiresAt: new Date(Date.now() + expirySeconds * 1000),
      usedAt: null,
    });
    const saved = await this.invitations.save(invitation);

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
    return this.members.save(this.members.create({ familyId: invitation.familyId, userId, role: FamilyRole.MEMBER }));
  }
}
