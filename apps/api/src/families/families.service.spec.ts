import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { FamiliesService } from "./families.service";
import { FamilyRole } from "../database/entities/family-member.entity";
import { RequestContext } from "../common/request-context";

describe("FamiliesService — role matrix (C7/C14)", () => {
  let service: FamiliesService;
  let familiesRepo: any;
  let membersRepo: any;
  let invitationsRepo: any;
  let usersRepo: any;
  let config: any;
  let notifications: any;
  let audit: any;
  let cache: any;

  const familyId = "family-1";
  const ctx: RequestContext = { userId: "actor-1", requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    familiesRepo = {
      create: jest.fn((x) => x),
      find: jest.fn(async () => []),
      findOne: jest.fn(async () => ({ id: familyId, name: "Test Family" })),
      save: jest.fn(async (x) => x),
      softDelete: jest.fn(),
    };
    membersRepo = { create: jest.fn((x) => x), findOne: jest.fn(), save: jest.fn(async (x) => x), delete: jest.fn(), find: jest.fn(async () => []) };
    invitationsRepo = { create: jest.fn((x) => x), save: jest.fn(async (x) => x) };
    usersRepo = { findOne: jest.fn(), findBy: jest.fn(async () => []) };
    config = { get: jest.fn(() => 604800) };
    notifications = { enqueue: jest.fn() };
    audit = { record: jest.fn() };
    cache = { getOrSet: jest.fn((_key: string, loader: () => Promise<unknown>) => loader()), invalidate: jest.fn(), invalidateMany: jest.fn() };
    service = new FamiliesService(familiesRepo, membersRepo, invitationsRepo, usersRepo, config, notifications, audit, cache);
  });

  describe("listForUser", () => {
    it("orders families by createdAt ASC (Local Onboarding + Family + Demo Data Phase: this dev DB was found to have pre-existing duplicate-named rows for one account; an unordered query made useCurrentFamily()'s families[0] pick inconsistently)", async () => {
      membersRepo.find.mockResolvedValue([{ familyId: "fam-a" }, { familyId: "fam-b" }]);
      await service.listForUser("user-1");
      expect(familiesRepo.find).toHaveBeenCalledWith(expect.objectContaining({ order: { createdAt: "ASC" } }));
    });

    it("returns an empty array without querying families when the user has no memberships", async () => {
      membersRepo.find.mockResolvedValue([]);
      const result = await service.listForUser("user-1");
      expect(result).toEqual([]);
      expect(familiesRepo.find).not.toHaveBeenCalled();
    });
  });

  describe("updateMemberRole", () => {
    it("ADMIN may change a MEMBER's role", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-1", familyId, role: FamilyRole.MEMBER });
      const result = await service.updateMemberRole(familyId, FamilyRole.ADMIN, "m-1", FamilyRole.ADMIN, ctx);
      expect(result.role).toBe(FamilyRole.ADMIN);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "FAMILY_MEMBER_ROLE_UPDATE", resourceId: "m-1", familyId }));
    });

    it("ADMIN may NOT change another ADMIN's role", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-2", familyId, role: FamilyRole.ADMIN });
      await expect(
        service.updateMemberRole(familyId, FamilyRole.ADMIN, "m-2", FamilyRole.MEMBER, ctx)
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("OWNER may change an ADMIN's role", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-2", familyId, role: FamilyRole.ADMIN });
      const result = await service.updateMemberRole(familyId, FamilyRole.OWNER, "m-2", FamilyRole.MEMBER, ctx);
      expect(result.role).toBe(FamilyRole.MEMBER);
    });

    it("no one may change the OWNER's role", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-owner", familyId, role: FamilyRole.OWNER });
      await expect(
        service.updateMemberRole(familyId, FamilyRole.OWNER, "m-owner", FamilyRole.ADMIN, ctx)
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("cannot promote a member to OWNER via this endpoint", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-1", familyId, role: FamilyRole.MEMBER });
      await expect(
        service.updateMemberRole(familyId, FamilyRole.OWNER, "m-1", FamilyRole.OWNER, ctx)
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("removeMember", () => {
    it("ADMIN may remove a MEMBER", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-1", familyId, userId: "u-1", role: FamilyRole.MEMBER });
      await service.removeMember(familyId, FamilyRole.ADMIN, "m-1", ctx);
      expect(membersRepo.delete).toHaveBeenCalledWith("m-1");
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "FAMILY_MEMBER_REMOVE", resourceId: "m-1" }));
    });

    it("ADMIN may NOT remove another ADMIN", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-2", familyId, role: FamilyRole.ADMIN });
      await expect(service.removeMember(familyId, FamilyRole.ADMIN, "m-2", ctx)).rejects.toBeInstanceOf(
        ForbiddenException
      );
    });

    it("no one may remove the OWNER", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-owner", familyId, role: FamilyRole.OWNER });
      await expect(service.removeMember(familyId, FamilyRole.OWNER, "m-owner", ctx)).rejects.toBeInstanceOf(
        ForbiddenException
      );
    });
  });

  describe("invite — C12", () => {
    it("reads the expiry duration from config, never a hardcoded value", async () => {
      await service.invite(familyId, "inviter-1", "+84900000000", ctx);
      expect(config.get).toHaveBeenCalledWith("invitationExpirySeconds", { infer: true });
    });

    it("writes a FAMILY_INVITE audit row", async () => {
      const result = await service.invite(familyId, "inviter-1", "+84900000000", ctx);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "FAMILY_INVITE", resourceId: result.id, familyId }));
    });
  });

  describe("create — audit + cache invalidation", () => {
    it("writes a FAMILY_CREATE audit row and invalidates the actor's list cache", async () => {
      familiesRepo.save.mockResolvedValueOnce({ id: "new-family", name: "New" });
      const family = await service.create(ctx.userId, "New", ctx);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "FAMILY_CREATE", resourceId: family.id }));
      expect(cache.invalidate).toHaveBeenCalledWith(`families:list:${ctx.userId}`);
    });
  });

  describe("update/delete — audit", () => {
    it("update writes FAMILY_UPDATE and invalidates both the detail cache and the actor's list cache", async () => {
      // Phase 5 (Family Management): live-caught bug — update() previously
      // invalidated only the detail cache, so useCurrentFamily()/the Family
      // page (both read GET /families, the list endpoint) kept showing the
      // pre-rename name to the very user who just renamed it, for up to
      // cacheTtlSeconds. Fixed to match delete()'s existing pattern below.
      await service.update(familyId, "Renamed", ctx);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "FAMILY_UPDATE", resourceId: familyId }));
      expect(cache.invalidateMany).toHaveBeenCalledWith([`families:detail:${familyId}`, `families:list:${ctx.userId}`]);
    });

    it("delete writes FAMILY_DELETE", async () => {
      await service.delete(familyId, ctx);
      expect(familiesRepo.softDelete).toHaveBeenCalledWith(familyId);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "FAMILY_DELETE", resourceId: familyId }));
    });
  });
});
