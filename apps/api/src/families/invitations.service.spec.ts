import { InvitationsService } from "./invitations.service";
import { InvitationStatus } from "../database/entities/family-invitation.entity";
import { FamilyRole } from "../database/entities/family-member.entity";
import {
  InvitationAlreadyUsedException,
  InvitationDeclinedException,
  InvitationExpiredException,
  InvitationNotFoundException,
} from "./exceptions/invitation.exceptions";

/**
 * Wave 4 (Tester) — unit tests for the accept-invitation feature's new
 * `InvitationsService`, a deliberately separate class from `FamiliesService`
 * (see the service's own doc comment) so `families.service.spec.ts` stays
 * untouched by this feature — this file is entirely new, no existing spec
 * file was modified to add it.
 *
 * Traces to ARCHITECTURE.md Revision 4 §D3 (accept/decline mechanics,
 * precedence order 1-6), §D4 (preview classification), §D1/§F (getMine
 * null-safe matching). Mirrors `families.service.spec.ts`'s own mocking
 * convention (plain jest.fn() repo doubles, no TestingModule).
 */
describe("InvitationsService", () => {
  let service: InvitationsService;
  let familiesRepo: any;
  let membersRepo: any;
  let invitationsRepo: any;
  let usersRepo: any;
  let cache: any;
  let qb: any;

  const familyId = "family-1";
  const userId = "user-1";
  const otherUserId = "user-2";
  const token = "tok-1";
  const futureDate = new Date(Date.now() + 60 * 60 * 1000);
  const pastDate = new Date(Date.now() - 60 * 60 * 1000);

  beforeEach(() => {
    qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn(async () => []),
    };
    familiesRepo = {
      findOne: jest.fn(async ({ where: { id } }: any) => ({ id, name: "Test Family" })),
      findBy: jest.fn(async () => []),
    };
    membersRepo = {
      findOne: jest.fn(async () => null),
      create: jest.fn((x: any) => x),
      save: jest.fn(async (x: any) => x),
    };
    invitationsRepo = {
      findOne: jest.fn(),
      update: jest.fn(async () => ({ affected: 1 })),
      find: jest.fn(async () => []),
      createQueryBuilder: jest.fn(() => qb),
    };
    usersRepo = { findOne: jest.fn() };
    cache = { invalidateMany: jest.fn() };
    service = new InvitationsService(familiesRepo, membersRepo, invitationsRepo, usersRepo, cache);
  });

  // ---------------------------------------------------------------------
  // getMine — §D1/§F null-safe phone/email matching
  // ---------------------------------------------------------------------
  describe("getMine", () => {
    it("returns [] without querying invitations when the caller has neither phone nor email", async () => {
      usersRepo.findOne.mockResolvedValue({ id: userId, phone: null, email: null });
      const result = await service.getMine(userId);
      expect(result).toEqual([]);
      expect(invitationsRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it("returns [] when the caller's user row does not exist", async () => {
      usersRepo.findOne.mockResolvedValue(null);
      const result = await service.getMine(userId);
      expect(result).toEqual([]);
      expect(invitationsRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it("queries phone-only, null-guarded, when the caller has only a phone (no email)", async () => {
      usersRepo.findOne.mockResolvedValue({ id: userId, phone: "+84900000001", email: null });
      qb.getMany.mockResolvedValue([]);
      await service.getMine(userId);
      const phoneClause = qb.andWhere.mock.calls.find((c: any[]) => typeof c[0] === "string" && c[0].includes("phone"));
      expect(phoneClause).toBeDefined();
      expect(phoneClause[0]).toContain("inv.phone IS NOT NULL");
      expect(phoneClause[1]).toEqual({ phone: "+84900000001" });
    });

    it("queries email-only, null-guarded, when the caller has only an email (AUTH-V1 case, Confirmed Fact 4)", async () => {
      usersRepo.findOne.mockResolvedValue({ id: userId, phone: null, email: "a@b.com" });
      qb.getMany.mockResolvedValue([]);
      await service.getMine(userId);
      const emailClause = qb.andWhere.mock.calls.find((c: any[]) => typeof c[0] === "string" && c[0].includes("email"));
      expect(emailClause).toBeDefined();
      expect(emailClause[0]).toContain("inv.email IS NOT NULL");
      expect(emailClause[1]).toEqual({ email: "a@b.com" });
    });

    it("queries a null-guarded OR-of-both when the caller has both phone and email", async () => {
      usersRepo.findOne.mockResolvedValue({ id: userId, phone: "+84900000001", email: "a@b.com" });
      qb.getMany.mockResolvedValue([]);
      await service.getMine(userId);
      const combinedClause = qb.andWhere.mock.calls.find(
        (c: any[]) => typeof c[0] === "string" && c[0].includes("phone") && c[0].includes("email")
      );
      expect(combinedClause).toBeDefined();
      expect(combinedClause[0]).toContain("inv.phone IS NOT NULL");
      expect(combinedClause[0]).toContain("inv.email IS NOT NULL");
      expect(combinedClause[1]).toEqual({ phone: "+84900000001", email: "a@b.com" });
    });

    it("scopes the query to PENDING, unexpired invitations only", async () => {
      usersRepo.findOne.mockResolvedValue({ id: userId, phone: "+84900000001", email: null });
      await service.getMine(userId);
      expect(qb.where).toHaveBeenCalledWith("inv.status = :status", { status: InvitationStatus.PENDING });
      const expiryClause = qb.andWhere.mock.calls.find((c: any[]) => typeof c[0] === "string" && c[0].includes("expiresAt"));
      expect(expiryClause).toBeDefined();
    });

    it("maps matching rows to {token, familyName, expiresAt}, resolving family names in one batch lookup", async () => {
      usersRepo.findOne.mockResolvedValue({ id: userId, phone: "+84900000001", email: null });
      qb.getMany.mockResolvedValue([
        { token: "tok-a", familyId: "fam-a", expiresAt: futureDate },
        { token: "tok-b", familyId: "fam-b", expiresAt: futureDate },
      ]);
      familiesRepo.findBy.mockResolvedValue([
        { id: "fam-a", name: "Family A" },
        { id: "fam-b", name: "Family B" },
      ]);
      const result = await service.getMine(userId);
      expect(result).toEqual([
        { token: "tok-a", familyName: "Family A", expiresAt: futureDate },
        { token: "tok-b", familyName: "Family B", expiresAt: futureDate },
      ]);
    });

    it("never returns resolvedByUserId in the mapped shape", async () => {
      usersRepo.findOne.mockResolvedValue({ id: userId, phone: "+84900000001", email: null });
      qb.getMany.mockResolvedValue([
        { token: "tok-a", familyId: "fam-a", expiresAt: futureDate, resolvedByUserId: "someone" },
      ]);
      familiesRepo.findBy.mockResolvedValue([{ id: "fam-a", name: "Family A" }]);
      const result = await service.getMine(userId);
      expect(result[0]).not.toHaveProperty("resolvedByUserId");
    });
  });

  // ---------------------------------------------------------------------
  // preview — §D4, DECLINED checked before EXPIRED/ALREADY_USED
  // ---------------------------------------------------------------------
  describe("preview", () => {
    it("throws InvitationNotFoundException for an unknown token", async () => {
      invitationsRepo.findOne.mockResolvedValue(null);
      await expect(service.preview(token)).rejects.toBeInstanceOf(InvitationNotFoundException);
    });

    it("throws InvitationDeclinedException for a DECLINED invitation, distinguishable from ALREADY_USED", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.DECLINED, expiresAt: futureDate, familyId });
      await expect(service.preview(token)).rejects.toBeInstanceOf(InvitationDeclinedException);
    });

    it("checks DECLINED before EXPIRED: a DECLINED invitation whose expiresAt is also in the past still yields INVITATION_DECLINED, never INVITATION_EXPIRED", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.DECLINED, expiresAt: pastDate, familyId });
      await expect(service.preview(token)).rejects.toBeInstanceOf(InvitationDeclinedException);
    });

    it("throws InvitationExpiredException (persisted-status case) for an EXPIRED invitation", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.EXPIRED, expiresAt: pastDate, familyId });
      await expect(service.preview(token)).rejects.toBeInstanceOf(InvitationExpiredException);
    });

    it("throws InvitationExpiredException (computed, not persisted) for a PENDING invitation past its expiresAt, and performs zero writes", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.PENDING, expiresAt: pastDate, familyId });
      await expect(service.preview(token)).rejects.toBeInstanceOf(InvitationExpiredException);
      expect(invitationsRepo.update).not.toHaveBeenCalled();
    });

    it("throws InvitationAlreadyUsedException for an ACCEPTED invitation", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.ACCEPTED, expiresAt: futureDate, familyId });
      await expect(service.preview(token)).rejects.toBeInstanceOf(InvitationAlreadyUsedException);
    });

    it("throws InvitationAlreadyUsedException for a REVOKED invitation", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.REVOKED, expiresAt: futureDate, familyId });
      await expect(service.preview(token)).rejects.toBeInstanceOf(InvitationAlreadyUsedException);
    });

    it("returns {familyName, expiresAt} for a valid PENDING unexpired invitation, performing zero writes", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.PENDING, expiresAt: futureDate, familyId });
      const result = await service.preview(token);
      expect(result).toEqual({ familyName: "Test Family", expiresAt: futureDate });
      expect(invitationsRepo.update).not.toHaveBeenCalled();
    });
  });

  // ---------------------------------------------------------------------
  // accept — §D3 mechanics, steps 1-6, exact precedence order
  // ---------------------------------------------------------------------
  describe("accept", () => {
    it("throws InvitationNotFoundException for an unknown token and creates no family_members row", async () => {
      invitationsRepo.findOne.mockResolvedValue(null);
      await expect(service.accept(token, userId)).rejects.toBeInstanceOf(InvitationNotFoundException);
      expect(membersRepo.save).not.toHaveBeenCalled();
    });

    it("throws InvitationDeclinedException for a DECLINED token, checked before any other branch, and creates no family_members row", async () => {
      invitationsRepo.findOne.mockResolvedValue({
        id: "inv-1",
        status: InvitationStatus.DECLINED,
        expiresAt: futureDate,
        familyId,
        resolvedByUserId: otherUserId,
      });
      await expect(service.accept(token, userId)).rejects.toBeInstanceOf(InvitationDeclinedException);
      expect(membersRepo.save).not.toHaveBeenCalled();
      expect(invitationsRepo.update).not.toHaveBeenCalled();
    });

    it("§D3 precedence: DECLINED wins even when the caller is already a member of the family via another path", async () => {
      invitationsRepo.findOne.mockResolvedValue({
        id: "inv-1",
        status: InvitationStatus.DECLINED,
        expiresAt: futureDate,
        familyId,
        resolvedByUserId: userId,
      });
      // Caller already has a membership row for this family via some other invitation.
      membersRepo.findOne.mockResolvedValue({ id: "member-existing", familyId, userId, role: FamilyRole.MEMBER });
      await expect(service.accept(token, userId)).rejects.toBeInstanceOf(InvitationDeclinedException);
      expect(membersRepo.save).not.toHaveBeenCalled();
    });

    it("throws InvitationDeclinedException for a DECLINED token regardless of which caller retries — same user", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.DECLINED, expiresAt: futureDate, familyId, resolvedByUserId: userId });
      await expect(service.accept(token, userId)).rejects.toBeInstanceOf(InvitationDeclinedException);
    });

    it("throws InvitationDeclinedException for a DECLINED token when a DIFFERENT authenticated user attempts accept", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.DECLINED, expiresAt: futureDate, familyId, resolvedByUserId: userId });
      await expect(service.accept(token, otherUserId)).rejects.toBeInstanceOf(InvitationDeclinedException);
      expect(membersRepo.save).not.toHaveBeenCalled();
    });

    it("flips a PENDING-but-expired invitation to EXPIRED (persisted) and throws InvitationExpiredException", async () => {
      const invitation = { id: "inv-1", status: InvitationStatus.PENDING, expiresAt: pastDate, familyId };
      invitationsRepo.findOne.mockResolvedValue(invitation);
      await expect(service.accept(token, userId)).rejects.toBeInstanceOf(InvitationExpiredException);
      expect(invitationsRepo.update).toHaveBeenCalledWith(
        { id: "inv-1", status: InvitationStatus.PENDING },
        { status: InvitationStatus.EXPIRED }
      );
      expect(membersRepo.save).not.toHaveBeenCalled();
    });

    it("throws InvitationExpiredException for an already-EXPIRED invitation without writing again", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.EXPIRED, expiresAt: pastDate, familyId });
      await expect(service.accept(token, userId)).rejects.toBeInstanceOf(InvitationExpiredException);
      expect(invitationsRepo.update).not.toHaveBeenCalled();
    });

    it("ALREADY_MEMBER same-user idempotency: an ACCEPTED token resolved by this same caller returns 200 ALREADY_MEMBER, no duplicate row", async () => {
      invitationsRepo.findOne.mockResolvedValue({
        id: "inv-1",
        status: InvitationStatus.ACCEPTED,
        expiresAt: futureDate,
        familyId,
        resolvedByUserId: userId,
      });
      const result = await service.accept(token, userId);
      expect(result).toEqual({ familyId, familyName: "Test Family", outcome: "ALREADY_MEMBER" });
      expect(membersRepo.save).not.toHaveBeenCalled();
    });

    it("ALREADY_USED different-user rejection: an ACCEPTED token resolved by a DIFFERENT user throws 409 for the new caller", async () => {
      invitationsRepo.findOne.mockResolvedValue({
        id: "inv-1",
        status: InvitationStatus.ACCEPTED,
        expiresAt: futureDate,
        familyId,
        resolvedByUserId: otherUserId,
      });
      await expect(service.accept(token, userId)).rejects.toBeInstanceOf(InvitationAlreadyUsedException);
      expect(membersRepo.save).not.toHaveBeenCalled();
    });

    it("throws InvitationAlreadyUsedException for a REVOKED token (forward-compat, unreachable this round)", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.REVOKED, expiresAt: futureDate, familyId });
      await expect(service.accept(token, userId)).rejects.toBeInstanceOf(InvitationAlreadyUsedException);
    });

    it("fresh accept of a valid PENDING unexpired token: flips to ACCEPTED, inserts a MEMBER row, invalidates caches, returns JOINED", async () => {
      const invitation = { id: "inv-1", status: InvitationStatus.PENDING, expiresAt: futureDate, familyId };
      invitationsRepo.findOne.mockResolvedValue(invitation);
      membersRepo.findOne.mockResolvedValue(null);

      const result = await service.accept(token, userId);

      expect(invitationsRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: "inv-1", status: InvitationStatus.PENDING }),
        expect.objectContaining({ status: InvitationStatus.ACCEPTED, resolvedByUserId: userId })
      );
      expect(membersRepo.create).toHaveBeenCalledWith({ familyId, userId, role: FamilyRole.MEMBER });
      expect(result).toEqual({ familyId, familyName: "Test Family", outcome: "JOINED" });
      expect(cache.invalidateMany).toHaveBeenCalledWith([`families:members:${familyId}`, `families:list:${userId}`]);
    });

    it("8.5 same-family idempotency: PENDING+unexpired accept when the caller already belongs to the family returns ALREADY_MEMBER, no duplicate row, invitation still flips to ACCEPTED", async () => {
      const invitation = { id: "inv-1", status: InvitationStatus.PENDING, expiresAt: futureDate, familyId };
      invitationsRepo.findOne.mockResolvedValue(invitation);
      membersRepo.findOne.mockResolvedValue({ id: "member-existing", familyId, userId, role: FamilyRole.ADMIN });

      const result = await service.accept(token, userId);

      expect(result).toEqual({ familyId, familyName: "Test Family", outcome: "ALREADY_MEMBER" });
      expect(membersRepo.create).not.toHaveBeenCalled();
      expect(membersRepo.save).not.toHaveBeenCalled();
      expect(invitationsRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: "inv-1" }),
        expect.objectContaining({ status: InvitationStatus.ACCEPTED })
      );
    });

    it("folds a UNIQUE(family_id,user_id) violation into ALREADY_MEMBER rather than surfacing a raw DB error", async () => {
      const invitation = { id: "inv-1", status: InvitationStatus.PENDING, expiresAt: futureDate, familyId };
      invitationsRepo.findOne.mockResolvedValue(invitation);
      membersRepo.findOne.mockResolvedValue(null);
      membersRepo.save.mockRejectedValue({ driverError: { code: "23505" } });

      const result = await service.accept(token, userId);
      expect(result).toEqual({ familyId, familyName: "Test Family", outcome: "ALREADY_MEMBER" });
    });

    it("re-throws a non-unique-violation error from the member insert instead of masking it", async () => {
      const invitation = { id: "inv-1", status: InvitationStatus.PENDING, expiresAt: futureDate, familyId };
      invitationsRepo.findOne.mockResolvedValue(invitation);
      membersRepo.findOne.mockResolvedValue(null);
      const boom = new Error("boom");
      membersRepo.save.mockRejectedValue(boom);

      await expect(service.accept(token, userId)).rejects.toBe(boom);
    });

    it("re-fetches and re-runs classification when the conditional UPDATE loses a race (affected: 0)", async () => {
      const pending = { id: "inv-1", status: InvitationStatus.PENDING, expiresAt: futureDate, familyId };
      const nowAccepted = { id: "inv-1", status: InvitationStatus.ACCEPTED, expiresAt: futureDate, familyId, resolvedByUserId: userId };
      invitationsRepo.findOne.mockResolvedValueOnce(pending).mockResolvedValueOnce(nowAccepted);
      invitationsRepo.update.mockResolvedValueOnce({ affected: 0 });

      const result = await service.accept(token, userId);
      expect(result).toEqual({ familyId, familyName: "Test Family", outcome: "ALREADY_MEMBER" });
      expect(invitationsRepo.findOne).toHaveBeenCalledTimes(2);
    });
  });

  // ---------------------------------------------------------------------
  // decline — §D3 mechanics, steps 1-6
  // ---------------------------------------------------------------------
  describe("decline", () => {
    it("throws InvitationNotFoundException for an unknown token", async () => {
      invitationsRepo.findOne.mockResolvedValue(null);
      await expect(service.decline(token, userId)).rejects.toBeInstanceOf(InvitationNotFoundException);
    });

    it("returns ALREADY_DECLINED for an already-DECLINED token, for any caller (no identity check needed)", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.DECLINED, expiresAt: futureDate, familyId, resolvedByUserId: otherUserId });
      const result = await service.decline(token, userId);
      expect(result).toEqual({ outcome: "ALREADY_DECLINED" });
      expect(invitationsRepo.update).not.toHaveBeenCalled();
    });

    it("flips a PENDING-but-expired invitation to EXPIRED and throws InvitationExpiredException", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.PENDING, expiresAt: pastDate, familyId });
      await expect(service.decline(token, userId)).rejects.toBeInstanceOf(InvitationExpiredException);
      expect(invitationsRepo.update).toHaveBeenCalledWith(
        { id: "inv-1", status: InvitationStatus.PENDING },
        { status: InvitationStatus.EXPIRED }
      );
    });

    it("throws InvitationAlreadyUsedException when attempting to decline an already-ACCEPTED invitation", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.ACCEPTED, expiresAt: futureDate, familyId });
      await expect(service.decline(token, userId)).rejects.toBeInstanceOf(InvitationAlreadyUsedException);
    });

    it("throws InvitationAlreadyUsedException for a REVOKED token", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.REVOKED, expiresAt: futureDate, familyId });
      await expect(service.decline(token, userId)).rejects.toBeInstanceOf(InvitationAlreadyUsedException);
    });

    it("fresh decline of a valid PENDING unexpired token flips it to DECLINED, sets resolvedByUserId, and creates no family_members row", async () => {
      invitationsRepo.findOne.mockResolvedValue({ id: "inv-1", status: InvitationStatus.PENDING, expiresAt: futureDate, familyId });
      const result = await service.decline(token, userId);
      expect(result).toEqual({ outcome: "DECLINED" });
      expect(invitationsRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: "inv-1", status: InvitationStatus.PENDING }),
        expect.objectContaining({ status: InvitationStatus.DECLINED, resolvedByUserId: userId })
      );
      expect(membersRepo.save).not.toHaveBeenCalled();
      expect(membersRepo.create).not.toHaveBeenCalled();
    });

    it("re-fetches and re-runs classification when the conditional UPDATE loses a race (affected: 0)", async () => {
      const pending = { id: "inv-1", status: InvitationStatus.PENDING, expiresAt: futureDate, familyId };
      const nowDeclined = { id: "inv-1", status: InvitationStatus.DECLINED, expiresAt: futureDate, familyId, resolvedByUserId: otherUserId };
      invitationsRepo.findOne.mockResolvedValueOnce(pending).mockResolvedValueOnce(nowDeclined);
      invitationsRepo.update.mockResolvedValueOnce({ affected: 0 });

      const result = await service.decline(token, userId);
      expect(result).toEqual({ outcome: "ALREADY_DECLINED" });
    });
  });

  // ---------------------------------------------------------------------
  // listPendingForFamily — §9, masking convention
  // ---------------------------------------------------------------------
  describe("listPendingForFamily", () => {
    it("scopes to PENDING + unexpired rows for the given family only", async () => {
      await service.listPendingForFamily(familyId);
      expect(invitationsRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ familyId, status: InvitationStatus.PENDING }) })
      );
    });

    it("masks phone and email independently and never exposes resolvedByUserId or the raw token", async () => {
      invitationsRepo.find.mockResolvedValue([
        { id: "inv-1", phone: "+84901234567", email: null, expiresAt: futureDate, token: "secret-token", resolvedByUserId: null },
        { id: "inv-2", phone: null, email: "tuan@gmail.com", expiresAt: futureDate, token: "secret-token-2", resolvedByUserId: null },
      ]);
      const result = await service.listPendingForFamily(familyId);
      expect(result[0]).toEqual({ id: "inv-1", maskedPhone: "***4567", maskedEmail: null, expiresAt: futureDate });
      expect(result[1]).toEqual({ id: "inv-2", maskedPhone: null, maskedEmail: "t***@gmail.com", expiresAt: futureDate });
      expect(result[0]).not.toHaveProperty("token");
      expect(result[0]).not.toHaveProperty("resolvedByUserId");
    });
  });
});
