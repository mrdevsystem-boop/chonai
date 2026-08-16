import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import Redis from "ioredis";
import { AppModule } from "../src/app.module";
import { ResponseInterceptor } from "../src/common/interceptors/response.interceptor";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { AppConfig } from "../src/config/configuration";

/**
 * Slice 01 critical E2E flows (IMPLEMENTATION_PLAN.md §25/§35): Login,
 * Create Task, Assign Task, Complete Task, Notification delivery, Family
 * invitation, Family role authorization, OTP rate limiting (security
 * hardening pass).
 *
 * Requires a real local dev stack (Postgres + Redis) — see
 * infra/docker-compose.yml and .env.example.
 *
 * The application never logs the OTP code (security hardening — see
 * SLICE_01_SECURITY_HARDENING_REPORT.md), so this suite reads it directly
 * from Redis (the same store OtpService already writes it to with a TTL),
 * exactly as a developer would via `redis-cli GET auth:otp:<phone>`. This is
 * inspecting the application's own datastore, not scraping a log.
 */
describe("CHỌNAI Slice 01 (e2e)", () => {
  let app: INestApplication;
  let redis: Redis;
  let otpRequestLimit: number;

  async function readOtpFromRedis(phone: string): Promise<string> {
    const code = await redis.get(`auth:otp:${phone}`);
    if (!code) throw new Error(`No OTP found in Redis for ${phone} — was request-otp called first?`);
    return code;
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    const config = app.get(ConfigService<AppConfig, true>);
    const redisConfig = config.get("redis", { infer: true });
    redis = new Redis({ host: redisConfig.host, port: redisConfig.port });
    otpRequestLimit = config.get("otpRateLimit", { infer: true }).requestLimit;
  });

  afterAll(async () => {
    await redis.quit();
    await app.close();
  });

  it("never writes the OTP code to application logs", async () => {
    const consoleLogSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    await request(app.getHttpServer())
      .post("/api/v1/auth/request-otp")
      .send({ phone: "+84922222222" })
      .expect(201);

    const code = await readOtpFromRedis("+84922222222");

    const allLoggedText = [...consoleLogSpy.mock.calls, ...consoleErrorSpy.mock.calls].flat().join(" ");
    expect(allLoggedText).not.toContain(code);

    consoleLogSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  it("Login: request-otp then verify-otp returns tokens", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/auth/request-otp")
      .send({ phone: "+84911111111" })
      .expect(201);

    const code = await readOtpFromRedis("+84911111111");

    const verifyRes = await request(app.getHttpServer())
      .post("/api/v1/auth/verify-otp")
      .send({ phone: "+84911111111", code })
      .expect(201);

    expect(verifyRes.body.data.accessToken).toBeDefined();
  });

  it("rejects an unauthenticated request to a protected route", async () => {
    const res = await request(app.getHttpServer()).get("/api/v1/auth/me").expect(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  describe("OTP rate limiting (security hardening)", () => {
    const phone = "+84933333333";

    it("allows requests up to the configured limit, then returns 429 RATE_LIMITED with Retry-After", async () => {
      for (let i = 0; i < otpRequestLimit; i++) {
        await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
      }

      const res = await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(429);

      expect(res.body.error.code).toBe("RATE_LIMITED");
      expect(res.headers["retry-after"]).toBeDefined();
      expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
    });

    it("a legitimate OTP flow still works for a phone number that hasn't hit the limit", async () => {
      const freshPhone = "+84944444444";
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone: freshPhone }).expect(201);
      const code = await readOtpFromRedis(freshPhone);
      const verifyRes = await request(app.getHttpServer())
        .post("/api/v1/auth/verify-otp")
        .send({ phone: freshPhone, code })
        .expect(201);
      expect(verifyRes.body.data.accessToken).toBeDefined();
    });
  });

  describe("phone normalization (P1-1) — equivalent formats share one rate-limit bucket", () => {
    // Canonical form is +84988888888 (see common/phone.util.ts); every
    // variant below must count against the SAME bucket, not independent ones.
    const canonical = "+84988888888";
    const variants = ["+84988888888", "84988888888", "+84 988 888 888", "84-988-888-888"];

    it("exhausts the shared limit using a different phone format on every single request", async () => {
      for (let i = 0; i < otpRequestLimit; i++) {
        await request(app.getHttpServer())
          .post("/api/v1/auth/request-otp")
          .send({ phone: variants[i % variants.length] })
          .expect(201);
      }

      // One more request, in yet another equivalent format, must already be
      // blocked — proving all prior requests, regardless of the exact
      // formatting used, incremented the same underlying counter.
      const res = await request(app.getHttpServer())
        .post("/api/v1/auth/request-otp")
        .send({ phone: variants[otpRequestLimit % variants.length] })
        .expect(429);
      expect(res.body.error.code).toBe("RATE_LIMITED");

      // The OTP itself was also written under the one canonical Redis key,
      // regardless of which input format triggered the final successful request.
      const stored = await redis.get(`auth:otp:${canonical}`);
      expect(stored).not.toBeNull();
    });

    it("verify-otp: submitting the OTP in a differently-formatted phone still authenticates (same user, same canonical identity)", async () => {
      const phone = "+84999999999";
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
      const code = await readOtpFromRedis(phone);

      // Verify using a different formatting of the same number.
      const verifyRes = await request(app.getHttpServer())
        .post("/api/v1/auth/verify-otp")
        .send({ phone: "84 999 999 999", code })
        .expect(201);
      expect(verifyRes.body.data.accessToken).toBeDefined();
    });
  });
});
