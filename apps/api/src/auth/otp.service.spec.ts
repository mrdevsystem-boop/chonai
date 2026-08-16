import { OtpService } from "./otp.service";

describe("OtpService", () => {
  let service: OtpService;
  let redis: any;
  let config: any;
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    redis = {
      set: jest.fn(async (key: string, value: string) => {
        store.set(key, value);
      }),
      get: jest.fn(async (key: string) => store.get(key) ?? null),
      del: jest.fn(async (key: string) => {
        store.delete(key);
      }),
    };
    config = { get: jest.fn(() => ({ otpTtlSeconds: 300 })) };
    service = new OtpService(redis, config);
  });

  it("generates a 6-digit code and stores it with a TTL", async () => {
    const code = await service.generateAndStore("+84900000000");
    expect(code).toMatch(/^\d{6}$/);
    expect(redis.set).toHaveBeenCalledWith("auth:otp:+84900000000", code, "EX", 300);
  });

  it("verifies a correct code and consumes it (single use)", async () => {
    const code = await service.generateAndStore("+84900000000");
    expect(await service.verify("+84900000000", code)).toBe(true);
    expect(await service.verify("+84900000000", code)).toBe(false);
  });

  it("rejects an incorrect code", async () => {
    await service.generateAndStore("+84900000000");
    expect(await service.verify("+84900000000", "000000")).toBe(false);
  });
});
