import { UnauthorizedException } from "@nestjs/common";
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
    auth: { accessTokenTtlSeconds: 900, refreshTokenTtlSeconds: 2592000, otpTtlSeconds: 300, jwtSecret: "test-secret" },
    otpRateLimit: { requestLimit: 3, requestWindowSeconds: 60, verifyLimit: 5, verifyWindowSeconds: 300 },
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
});
