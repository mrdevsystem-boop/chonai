import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { FamiliesService } from "./families.service";
import { FamilyRole } from "../database/entities/family-member.entity";

describe("FamiliesService — role matrix (C7/C14)", () => {
  let service: FamiliesService;
  let familiesRepo: any;
  let membersRepo: any;
  let invitationsRepo: any;
  let usersRepo: any;
  let config: any;
  let notifications: any;

  const familyId = "family-1";

  beforeEach(() => {
    familiesRepo = { findOne: jest.fn(async () => ({ id: familyId, name: "Test Family" })) };
    membersRepo = { findOne: jest.fn(), save: jest.fn(async (x) => x), delete: jest.fn() };
    invitationsRepo = { create: jest.fn((x) => x), save: jest.fn(async (x) => x) };
    usersRepo = { findOne: jest.fn() };
    config = { get: jest.fn(() => 604800) };
    notifications = { enqueue: jest.fn() };
    service = new FamiliesService(familiesRepo, membersRepo, invitationsRepo, usersRepo, config, notifications);
  });

  describe("updateMemberRole", () => {
    it("ADMIN may change a MEMBER's role", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-1", familyId, role: FamilyRole.MEMBER });
      const result = await service.updateMemberRole(familyId, FamilyRole.ADMIN, "m-1", FamilyRole.ADMIN);
      expect(result.role).toBe(FamilyRole.ADMIN);
    });

    it("ADMIN may NOT change another ADMIN's role", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-2", familyId, role: FamilyRole.ADMIN });
      await expect(
        service.updateMemberRole(familyId, FamilyRole.ADMIN, "m-2", FamilyRole.MEMBER)
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("OWNER may change an ADMIN's role", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-2", familyId, role: FamilyRole.ADMIN });
      const result = await service.updateMemberRole(familyId, FamilyRole.OWNER, "m-2", FamilyRole.MEMBER);
      expect(result.role).toBe(FamilyRole.MEMBER);
    });

    it("no one may change the OWNER's role", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-owner", familyId, role: FamilyRole.OWNER });
      await expect(
        service.updateMemberRole(familyId, FamilyRole.OWNER, "m-owner", FamilyRole.ADMIN)
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("cannot promote a member to OWNER via this endpoint", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-1", familyId, role: FamilyRole.MEMBER });
      await expect(
        service.updateMemberRole(familyId, FamilyRole.OWNER, "m-1", FamilyRole.OWNER)
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("removeMember", () => {
    it("ADMIN may remove a MEMBER", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-1", familyId, role: FamilyRole.MEMBER });
      await service.removeMember(familyId, FamilyRole.ADMIN, "m-1");
      expect(membersRepo.delete).toHaveBeenCalledWith("m-1");
    });

    it("ADMIN may NOT remove another ADMIN", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-2", familyId, role: FamilyRole.ADMIN });
      await expect(service.removeMember(familyId, FamilyRole.ADMIN, "m-2")).rejects.toBeInstanceOf(
        ForbiddenException
      );
    });

    it("no one may remove the OWNER", async () => {
      membersRepo.findOne.mockResolvedValue({ id: "m-owner", familyId, role: FamilyRole.OWNER });
      await expect(service.removeMember(familyId, FamilyRole.OWNER, "m-owner")).rejects.toBeInstanceOf(
        ForbiddenException
      );
    });
  });

  describe("invite — C12", () => {
    it("reads the expiry duration from config, never a hardcoded value", async () => {
      await service.invite(familyId, "inviter-1", "+84900000000");
      expect(config.get).toHaveBeenCalledWith("invitationExpirySeconds", { infer: true });
    });
  });
});
