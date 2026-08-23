import { ConflictException, UnauthorizedException } from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { AuthService } from "./auth.service";
import { TooManyRequestsException } from "../common/exceptions/too-many-requests.exception";

describe("AuthService", () => {
  let service: AuthService;
  let usersRepo: any;
  let redis: any;
  let otp: any;
  let jwt: any;
  let config: any;
  let rateLimit: any;

  const configValues: Record<string, unknown> = {
    auth: {
      accessTokenTtlSeconds: 900,
      refreshTokenTtlSeconds: 2592000,
      otpTtlSeconds: 300,
      passwordResetTtlSeconds: 900,
      jwtSecret: "test-secret",
    },
    otpRateLimit: { requestLimit: 3, requestWindowSeconds: 60, verifyLimit: 5, verifyWindowSeconds: 300 },
    loginRateLimit: { limit: 5, windowSeconds: 60 },
  };

  beforeEach(() => {
    usersRepo = {
      findOne: jest.fn(),
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: "user-1", ...x })),
    };
    redis = { get: jest.fn(), set: jest.fn(), del: jest.fn() };
    otp = { generateAndStore: jest.fn(async () => "123456"), verify: jest.fn() };
    jwt = { sign: jest.fn(() => "signed.jwt.token") };
    config = { get: jest.fn((key: string) => configValues[key]) };
    rateLimit = { checkAndIncrement: jest.fn(async () => ({ allowed: true, remaining: 2, retryAfterSeconds: 0 })) };
    service = new AuthService(usersRepo, redis, otp, jwt, config, rateLimit);
  });

  it("verifyOtp creates a new user on first login by phone", async () => {
    otp.verify.mockResolvedValue(true);
    usersRepo.findOne.mockResolvedValue(null);
    const result = await service.verifyOtp("+84900000000", "123456");
    expect(usersRepo.save).toHaveBeenCalled();
    expect(result.accessToken).toBe("signed.jwt.token");
    expect(result.refreshToken).toBeDefined();
  });

  it("verifyOtp reuses an existing user for the same phone", async () => {
    otp.verify.mockResolvedValue(true);
    usersRepo.findOne.mockResolvedValue({ id: "existing-user", phone: "+84900000000" });
    const result = await service.verifyOtp("+84900000000", "123456");
    expect(usersRepo.save).not.toHaveBeenCalled();
    expect(result.userId).toBe("existing-user");
  });

  it("verifyOtp rejects an invalid code", async () => {
    otp.verify.mockResolvedValue(false);
    await expect(service.verifyOtp("+84900000000", "000000")).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("refresh rotates the token: old refresh token is single-use", async () => {
    redis.get.mockResolvedValue("user-1");
    usersRepo.findOne.mockResolvedValue({ id: "user-1", phone: "+84900000000" });
    await service.refresh("old-refresh-token");
    expect(redis.del).toHaveBeenCalledWith("auth:refresh:old-refresh-token");
  });

  it("refresh rejects an unknown/expired refresh token", async () => {
    redis.get.mockResolvedValue(null);
    await expect(service.refresh("bad-token")).rejects.toBeInstanceOf(UnauthorizedException);
  });

  describe("OTP rate limiting (security hardening)", () => {
    it("requestOtp checks the request-rate key with the configured request limit/window", async () => {
      await service.requestOtp("+84900000000");
      expect(rateLimit.checkAndIncrement).toHaveBeenCalledWith("auth:otp-rate:request:+84900000000", 3, 60);
    });

    it("requestOtp throws TooManyRequestsException and never generates a code when the request limit is exceeded", async () => {
      rateLimit.checkAndIncrement.mockResolvedValue({ allowed: false, remaining: 0, retryAfterSeconds: 42 });
      await expect(service.requestOtp("+84900000000")).rejects.toBeInstanceOf(TooManyRequestsException);
      expect(otp.generateAndStore).not.toHaveBeenCalled();
    });

    it("verifyOtp checks the verify-rate key with the configured verify limit/window", async () => {
      otp.verify.mockResolvedValue(true);
      usersRepo.findOne.mockResolvedValue({ id: "user-1", phone: "+84900000000" });
      await service.verifyOtp("+84900000000", "123456");
      expect(rateLimit.checkAndIncrement).toHaveBeenCalledWith("auth:otp-rate:verify:+84900000000", 5, 300);
    });

    it("verifyOtp throws TooManyRequestsException and never checks the code when the verify limit is exceeded", async () => {
      rateLimit.checkAndIncrement.mockResolvedValue({ allowed: false, remaining: 0, retryAfterSeconds: 17 });
      await expect(service.verifyOtp("+84900000000", "123456")).rejects.toBeInstanceOf(TooManyRequestsException);
      expect(otp.verify).not.toHaveBeenCalled();
    });
  });

  describe("AUTH V1 — email + password (Owner decision, 2026-08-23)", () => {
    it("register creates a user with a bcrypt hash (never the plaintext password) and returns tokens", async () => {
      usersRepo.findOne.mockResolvedValue(null);
      const result = await service.register("New@Example.com", "correct-horse-battery");
      expect(usersRepo.findOne).toHaveBeenCalledWith({ where: { email: "New@Example.com" } });
      const created = usersRepo.create.mock.calls[0][0];
      expect(created.email).toBe("New@Example.com");
      expect(created.passwordHash).not.toBe("correct-horse-battery");
      expect(await bcrypt.compare("correct-horse-battery", created.passwordHash)).toBe(true);
      expect(result.accessToken).toBe("signed.jwt.token");
      expect(result.userId).toBe("user-1");
    });

    it("register rejects a duplicate email", async () => {
      usersRepo.findOne.mockResolvedValue({ id: "existing", email: "dup@example.com" });
      await expect(service.register("dup@example.com", "correct-horse-battery")).rejects.toBeInstanceOf(ConflictException);
      expect(usersRepo.save).not.toHaveBeenCalled();
    });

    it("login succeeds with the correct password and returns tokens, never the hash", async () => {
      const passwordHash = await bcrypt.hash("correct-horse-battery", 4);
      usersRepo.findOne.mockResolvedValue({ id: "user-1", email: "user@example.com", phone: null, passwordHash });
      const result = await service.login("user@example.com", "correct-horse-battery");
      expect(result.accessToken).toBe("signed.jwt.token");
      expect(result.userId).toBe("user-1");
      expect(result).not.toHaveProperty("passwordHash");
    });

    it("login rejects a wrong password with a generic error", async () => {
      const passwordHash = await bcrypt.hash("correct-horse-battery", 4);
      usersRepo.findOne.mockResolvedValue({ id: "user-1", email: "user@example.com", passwordHash });
      await expect(service.login("user@example.com", "wrong-password")).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("login rejects an unknown email with the identical generic error (no account-existence leak)", async () => {
      usersRepo.findOne.mockResolvedValue(null);
      let unknownEmailError: unknown;
      let wrongPasswordError: unknown;
      try {
        await service.login("nobody@example.com", "whatever");
      } catch (e) {
        unknownEmailError = e;
      }
      const passwordHash = await bcrypt.hash("correct-horse-battery", 4);
      usersRepo.findOne.mockResolvedValue({ id: "user-1", email: "user@example.com", passwordHash });
      try {
        await service.login("user@example.com", "wrong-password");
      } catch (e) {
        wrongPasswordError = e;
      }
      expect(unknownEmailError).toBeInstanceOf(UnauthorizedException);
      expect(wrongPasswordError).toBeInstanceOf(UnauthorizedException);
      expect((unknownEmailError as Error).message).toBe((wrongPasswordError as Error).message);
    });

    it("login is rate-limited per email using the configured login limits", async () => {
      usersRepo.findOne.mockResolvedValue(null);
      await service.login("user@example.com", "whatever").catch(() => undefined);
      expect(rateLimit.checkAndIncrement).toHaveBeenCalledWith("auth:login-rate:user@example.com", 5, 60);
    });

    it("login throws TooManyRequestsException and never touches the DB when rate-limited", async () => {
      rateLimit.checkAndIncrement.mockResolvedValue({ allowed: false, remaining: 0, retryAfterSeconds: 30 });
      await expect(service.login("user@example.com", "whatever")).rejects.toBeInstanceOf(TooManyRequestsException);
      expect(usersRepo.findOne).not.toHaveBeenCalled();
    });

    it("me never returns passwordHash", async () => {
      usersRepo.findOne.mockResolvedValue({ id: "user-1", email: "user@example.com", passwordHash: "$2b$04$somehash" });
      const result = await service.me("user-1");
      expect(result).not.toHaveProperty("passwordHash");
    });

    it("forgotPassword stores a reset token in Redis when the email exists, and always returns sent:true", async () => {
      usersRepo.findOne.mockResolvedValue({ id: "user-1", email: "user@example.com" });
      const result = await service.forgotPassword("user@example.com");
      expect(redis.set).toHaveBeenCalledWith("auth:reset:user@example.com", expect.any(String), "EX", 900);
      expect(result).toEqual({ sent: true });
    });

    it("forgotPassword does not touch Redis for an unknown email, but still returns sent:true (no account-existence leak)", async () => {
      usersRepo.findOne.mockResolvedValue(null);
      const result = await service.forgotPassword("nobody@example.com");
      expect(redis.set).not.toHaveBeenCalled();
      expect(result).toEqual({ sent: true });
    });

    it("resetPassword rejects an invalid/expired token", async () => {
      redis.get.mockResolvedValue(null);
      await expect(service.resetPassword("user@example.com", "bad-token", "new-password-123")).rejects.toBeInstanceOf(
        UnauthorizedException
      );
    });

    it("resetPassword updates the hash and deletes the token (single-use) on a valid token", async () => {
      redis.get.mockResolvedValue("valid-token");
      const user = { id: "user-1", email: "user@example.com", passwordHash: "old-hash" };
      usersRepo.findOne.mockResolvedValue(user);
      const result = await service.resetPassword("user@example.com", "valid-token", "new-password-123");
      expect(usersRepo.save).toHaveBeenCalled();
      const saved = usersRepo.save.mock.calls[0][0];
      expect(saved.passwordHash).not.toBe("old-hash");
      expect(await bcrypt.compare("new-password-123", saved.passwordHash)).toBe(true);
      expect(redis.del).toHaveBeenCalledWith("auth:reset:user@example.com");
      expect(result).toEqual({ reset: true });
    });
  });
});
