import { NotFoundException } from "@nestjs/common";
import { UsersService } from "./users.service";
import { RequestContext } from "../common/request-context";

describe("UsersService.updateMe (C3: displayName/avatar only)", () => {
  let users: any;
  let audit: any;
  let storage: any;
  let config: any;
  let service: UsersService;
  const ctx: RequestContext = { userId: "u-1", requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    users = {
      findOne: jest.fn(async () => ({ id: "u-1", phone: "+84900000001", displayName: "Old Name", avatar: null })),
      save: jest.fn(async (x: unknown) => x),
    };
    audit = { record: jest.fn() };
    // avatar-upload feature: UsersService now also depends on StorageProvider
    // + ConfigService (uploadAvatar/removeAvatar) — unused by these
    // pre-existing updateMe tests, stubbed only to satisfy the constructor.
    storage = { upload: jest.fn(), delete: jest.fn(), extractKey: jest.fn() };
    config = { get: jest.fn() };
    service = new UsersService(users, audit, storage, config);
  });

  it("updates displayName only", async () => {
    const result = await service.updateMe("u-1", { displayName: "New Name" }, ctx);
    expect(result.displayName).toBe("New Name");
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "USER_PROFILE_UPDATE", resourceId: "u-1", metadata: { fieldsChanged: ["displayName"] } }));
  });

  it("updates avatar only", async () => {
    const result = await service.updateMe("u-1", { avatar: "https://example.com/a.png" }, ctx);
    expect(result.avatar).toBe("https://example.com/a.png");
  });

  it("clears avatar when given an empty string", async () => {
    users.findOne.mockResolvedValueOnce({ id: "u-1", phone: "+84900000001", displayName: "Old Name", avatar: "https://old.example.com/a.png" });
    const result = await service.updateMe("u-1", { avatar: "" }, ctx);
    expect(result.avatar).toBeNull();
  });

  it("never touches phone or any field beyond displayName/avatar", async () => {
    const result = await service.updateMe("u-1", { displayName: "New Name" } as any, ctx);
    expect(result.phone).toBe("+84900000001");
  });

  it("leaves fields unset in the DTO untouched", async () => {
    const result = await service.updateMe("u-1", {}, ctx);
    expect(result.displayName).toBe("Old Name");
    expect(result.avatar).toBeNull();
  });

  it("throws NotFoundException for a nonexistent user", async () => {
    users.findOne.mockResolvedValueOnce(null);
    await expect(service.updateMe("missing", { displayName: "X" }, ctx)).rejects.toBeInstanceOf(NotFoundException);
  });

  it("audit metadata never includes the actual new field values (only which fields changed)", async () => {
    await service.updateMe("u-1", { displayName: "Sensitive Real Name" }, ctx);
    const call = audit.record.mock.calls[0][0];
    expect(JSON.stringify(call.metadata)).not.toContain("Sensitive Real Name");
  });
});
