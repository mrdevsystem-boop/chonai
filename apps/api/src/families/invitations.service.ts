import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, MoreThan, Repository } from "typeorm";
import { Family } from "../database/entities/family.entity";
import { FamilyMember, FamilyRole } from "../database/entities/family-member.entity";
import { FamilyInvitation, InvitationStatus } from "../database/entities/family-invitation.entity";
import { User } from "../database/entities/user.entity";
import { CacheService } from "../common/cache.service";
import { maskEmail } from "../common/email.util";
import { maskPhone } from "../common/phone.util";
import {
  InvitationAlreadyUsedException,
  InvitationDeclinedException,
  InvitationExpiredException,
  InvitationNotFoundException,
} from "./exceptions/invitation.exceptions";

export interface MineInvitation {
  token: string;
  familyName: string;
  expiresAt: Date;
}

export interface InvitationPreview {
  familyName: string;
  expiresAt: Date;
}

export interface AcceptResult {
  familyId: string;
  familyName: string;
  outcome: "JOINED" | "ALREADY_MEMBER";
}

export interface DeclineResult {
  outcome: "DECLINED" | "ALREADY_DECLINED";
}

export interface PendingInvitationRow {
  id: string;
  maskedPhone: string | null;
  maskedEmail: string | null;
  expiresAt: Date;
}

/**
 * Classification/precedence engine for the accept-invitation feature
 * (ARCHITECTURE.md Revision 4 §D3/§D4/§E) — deliberately a NEW, separate
 * service from `FamiliesService`, not new methods added to it, so the
 * frozen `families.service.spec.ts` stays fully insulated from this
 * feature's logic (IMPLEMENTATION_PLAN.md W2-4/§Wave 2 file-conflict
 * rationale). The legacy `FamiliesService.acceptInvitation()` remains
 * completely untouched and uncalled by this service.
 *
 * §D3/§F's single most important correctness rule: the `DECLINED` terminal
 * check must be the FIRST status branch evaluated in both `preview()` and
 * `accept()`, before any expiry/idempotency/membership-shortcut logic —
 * this is what prevents a "declined, but recipient happens to already be a
 * member of that family via another path" edge case from silently
 * succeeding.
 */
@Injectable()
export class InvitationsService {
  constructor(
    @InjectRepository(Family) private readonly families: Repository<Family>,
    @InjectRepository(FamilyMember) private readonly members: Repository<FamilyMember>,
    @InjectRepository(FamilyInvitation) private readonly invitations: Repository<FamilyInvitation>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly cache: CacheService
  ) {}

  /**
   * §D1/§14: self-scoped, resolved server-side from the caller's own `User`
   * row — never a client-supplied identifier. §F's post-P0 null-safety
   * requirement: each identifier clause is explicitly null-guarded so two
   * `NULL`s (an invitation with no phone matched against a user with no
   * phone, etc.) can never count as a match.
   */
  async getMine(userId: string): Promise<MineInvitation[]> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user || (!user.phone && !user.email)) return [];

    const qb = this.invitations
      .createQueryBuilder("inv")
      .where("inv.status = :status", { status: InvitationStatus.PENDING })
      .andWhere("inv.expiresAt > :now", { now: new Date() });

    if (user.phone && user.email) {
      qb.andWhere("((inv.phone IS NOT NULL AND inv.phone = :phone) OR (inv.email IS NOT NULL AND inv.email = :email))", {
        phone: user.phone,
        email: user.email,
      });
    } else if (user.phone) {
      qb.andWhere("inv.phone IS NOT NULL AND inv.phone = :phone", { phone: user.phone });
    } else {
      qb.andWhere("inv.email IS NOT NULL AND inv.email = :email", { email: user.email });
    }

    const rows = await qb.getMany();
    if (rows.length === 0) return [];

    const families = await this.families.findBy({ id: In(rows.map((r) => r.familyId)) });
    const nameById = new Map(families.map((f) => [f.id, f.name]));
    return rows.map((r) => ({ token: r.token, familyName: nameById.get(r.familyId) ?? "", expiresAt: r.expiresAt }));
  }

  /**
   * §D4: zero writes. Runs the same classification as accept()'s
   * not-found/declined/expired/already-used steps so preview and
   * accept/decline all agree on state from one shared source of truth — the
   * lazy `EXPIRED` persistence happens only inside accept/decline, never as
   * a side effect of a read.
   */
  async preview(token: string): Promise<InvitationPreview> {
    const invitation = await this.invitations.findOne({ where: { token } });
    if (!invitation) throw new InvitationNotFoundException();

    if (invitation.status === InvitationStatus.DECLINED) {
      throw new InvitationDeclinedException();
    }
    if (invitation.status === InvitationStatus.EXPIRED) {
      throw new InvitationExpiredException();
    }
    if (invitation.status === InvitationStatus.PENDING && invitation.expiresAt.getTime() < Date.now()) {
      // Computed only — never persisted by a read (§D4).
      throw new InvitationExpiredException();
    }
    if (invitation.status === InvitationStatus.ACCEPTED || invitation.status === InvitationStatus.REVOKED) {
      throw new InvitationAlreadyUsedException();
    }

    const family = await this.families.findOne({ where: { id: invitation.familyId } });
    return { familyName: family?.name ?? "", expiresAt: invitation.expiresAt };
  }

  /** Full §D3 accept mechanics, steps 1-6, in that exact order. */
  async accept(token: string, userId: string): Promise<AcceptResult> {
    const invitation = await this.invitations.findOne({ where: { token } });
    if (!invitation) throw new InvitationNotFoundException();

    // Step 2 — checked first, unconditionally, before anything else below.
    if (invitation.status === InvitationStatus.DECLINED) {
      throw new InvitationDeclinedException();
    }

    // Step 3.
    if (invitation.status === InvitationStatus.PENDING && invitation.expiresAt.getTime() < Date.now()) {
      await this.invitations.update({ id: invitation.id, status: InvitationStatus.PENDING }, { status: InvitationStatus.EXPIRED });
      throw new InvitationExpiredException();
    }
    if (invitation.status === InvitationStatus.EXPIRED) {
      throw new InvitationExpiredException();
    }

    // Step 4.
    if (invitation.status === InvitationStatus.ACCEPTED) {
      if (invitation.resolvedByUserId === userId) {
        const family = await this.families.findOne({ where: { id: invitation.familyId } });
        return { familyId: invitation.familyId, familyName: family?.name ?? "", outcome: "ALREADY_MEMBER" };
      }
      throw new InvitationAlreadyUsedException();
    }

    // Step 5 (unreachable this round, forward-compat only — no revoke endpoint exists).
    if (invitation.status === InvitationStatus.REVOKED) {
      throw new InvitationAlreadyUsedException();
    }

    // Step 6 — status is PENDING and unexpired at this point.
    const result = await this.invitations.update(
      { id: invitation.id, status: InvitationStatus.PENDING, expiresAt: MoreThan(new Date()) },
      { status: InvitationStatus.ACCEPTED, resolvedByUserId: userId, usedAt: new Date() }
    );
    if (result.affected === 0) {
      // Lost a race (double-submit/retry, or expiry crossed between our read
      // and this write) — re-fetch and re-run classification against the
      // now-current state, per §D3 step 6.
      return this.accept(token, userId);
    }

    const family = await this.families.findOne({ where: { id: invitation.familyId } });
    const familyName = family?.name ?? "";

    const existingMember = await this.members.findOne({ where: { familyId: invitation.familyId, userId } });
    if (existingMember) {
      return { familyId: invitation.familyId, familyName, outcome: "ALREADY_MEMBER" };
    }
    try {
      await this.members.save(this.members.create({ familyId: invitation.familyId, userId, role: FamilyRole.MEMBER }));
    } catch (err) {
      if (!this.isUniqueViolation(err)) throw err;
      // Concurrent-insert race caught by the existing UNIQUE(family_id,
      // user_id) DB constraint — folded into ALREADY_MEMBER, never surfaced
      // as a raw DB error (§D3 step 6).
      return { familyId: invitation.familyId, familyName, outcome: "ALREADY_MEMBER" };
    }
    await this.cache.invalidateMany([`families:members:${invitation.familyId}`, `families:list:${userId}`]);
    return { familyId: invitation.familyId, familyName, outcome: "JOINED" };
  }

  /** Full §D3 decline mechanics, steps 1-6. */
  async decline(token: string, userId: string): Promise<DeclineResult> {
    const invitation = await this.invitations.findOne({ where: { token } });
    if (!invitation) throw new InvitationNotFoundException();

    // Step 2 — decline never creates a row, so replaying a decline from any
    // caller (including a different one) is harmless, unlike accept.
    if (invitation.status === InvitationStatus.DECLINED) {
      return { outcome: "ALREADY_DECLINED" };
    }

    // Step 3.
    if (invitation.status === InvitationStatus.PENDING && invitation.expiresAt.getTime() < Date.now()) {
      await this.invitations.update({ id: invitation.id, status: InvitationStatus.PENDING }, { status: InvitationStatus.EXPIRED });
      throw new InvitationExpiredException();
    }
    if (invitation.status === InvitationStatus.EXPIRED) {
      throw new InvitationExpiredException();
    }

    // Step 4 — cannot decline something already joined.
    if (invitation.status === InvitationStatus.ACCEPTED) {
      throw new InvitationAlreadyUsedException();
    }
    // Step 5 (unreachable this round, forward-compat only).
    if (invitation.status === InvitationStatus.REVOKED) {
      throw new InvitationAlreadyUsedException();
    }

    // Step 6 — status is PENDING and unexpired at this point.
    const result = await this.invitations.update(
      { id: invitation.id, status: InvitationStatus.PENDING, expiresAt: MoreThan(new Date()) },
      { status: InvitationStatus.DECLINED, resolvedByUserId: userId }
    );
    if (result.affected === 0) {
      return this.decline(token, userId);
    }
    return { outcome: "DECLINED" };
  }

  /**
   * BA §9: all PENDING, unexpired invitations for the family, unfiltered by
   * `invitedBy` — any OWNER/ADMIN sees every pending invitation, not just
   * the ones they personally sent (BA §9 AC3). `resolvedByUserId` is never
   * exposed here (§F).
   */
  async listPendingForFamily(familyId: string): Promise<PendingInvitationRow[]> {
    const rows = await this.invitations.find({
      where: { familyId, status: InvitationStatus.PENDING, expiresAt: MoreThan(new Date()) },
    });
    return rows.map((r) => ({
      id: r.id,
      maskedPhone: r.phone ? maskPhone(r.phone) : null,
      maskedEmail: r.email ? maskEmail(r.email) : null,
      expiresAt: r.expiresAt,
    }));
  }

  /** Postgres error code 23505 = unique_violation — same duck-typed driverError check as HttpExceptionFilter's 22P02 handling. */
  private isUniqueViolation(err: unknown): boolean {
    const driverError = (err as { driverError?: { code?: string } })?.driverError;
    return driverError?.code === "23505";
  }
}
