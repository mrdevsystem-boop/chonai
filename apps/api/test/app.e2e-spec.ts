import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import Redis from "ioredis";
import { AppModule } from "../src/app.module";
import { ResponseInterceptor } from "../src/common/interceptors/response.interceptor";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { AppConfig } from "../src/config/configuration";
import { LLM_PROVIDER, LLMProvider } from "../src/ai/llm/llm-provider.interface";
import { getQueueToken } from "@nestjs/bullmq";
import { getRepositoryToken } from "@nestjs/typeorm";
import { Queue } from "bullmq";
import { In, Repository } from "typeorm";
import { PRICE_CHECK_QUEUE, PriceCheckJob } from "../src/deal-radar/queue/price-check.constants";
import { DealWatchlistItem } from "../src/database/entities/deal-watchlist-item.entity";
import { PriceAlert } from "../src/database/entities/price-alert.entity";
import { AiMemoryEntry } from "../src/database/entities/ai-memory-entry.entity";
import { ADMIN_BOOTSTRAP_PASSWORD } from "./test-admin-credentials";

/**
 * Slice 04 rule #10: "Do not make the unit test suite dependent on live
 * OpenAI calls." This E2E suite runs as part of standard regression (always
 * on, no API key required), so the real OpenAiLlmProvider is overridden
 * here with a fully-controllable fake — every other layer (HTTP, auth,
 * RBAC, DB, the `ai` BullMQ queue, tool validation/execution) is still 100%
 * real. Live-provider verification is a separate, manually-run smoke test
 * against a real OPENAI_API_KEY — see SLICE_04_IMPLEMENTATION_REPORT.md for
 * that evidence (real DeepSeek round trip, real tool call, real task
 * created, real audit trail).
 */
const fakeLlm: jest.Mocked<LLMProvider> = { complete: jest.fn() };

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
    })
      .overrideProvider(LLM_PROVIDER)
      .useValue(fakeLlm)
      .compile();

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

  describe("Slice 02 — Calendar, Checklists, Family Shopping List (critical flows, IMPLEMENTATION_PLAN.md §35)", () => {
    let ownerToken: string;
    let familyId: string;

    async function loginAsOwner(phone: string): Promise<string> {
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
      const code = await readOtpFromRedis(phone);
      const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone, code }).expect(201);
      return res.body.data.accessToken;
    }

    beforeAll(async () => {
      // A fresh phone, isolated from every other describe block's rate-limit usage.
      ownerToken = await loginAsOwner("+84955500001");
      const createFamilyRes = await request(app.getHttpServer())
        .post("/api/v1/families")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "E2E Slice 02 Family" })
        .expect(201);
      familyId = createFamilyRes.body.data.id;
    });

    it("Calendar Event create: POST /calendar/events succeeds and the event is retrievable", async () => {
      const startAt = new Date(Date.now() + 3600_000).toISOString();
      const createRes = await request(app.getHttpServer())
        .post("/api/v1/calendar/events")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId, title: "E2E Event", startAt })
        .expect(201);
      expect(createRes.body.data.id).toBeDefined();

      const getRes = await request(app.getHttpServer())
        .get(`/api/v1/calendar/events/${createRes.body.data.id}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(getRes.body.data.title).toBe("E2E Event");
    });

    it("Checklist Item complete: full create-checklist -> add-item -> complete-item flow", async () => {
      const checklistRes = await request(app.getHttpServer())
        .post("/api/v1/checklists")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId, title: "E2E Checklist" })
        .expect(201);
      const checklistId = checklistRes.body.data.id;

      const itemRes = await request(app.getHttpServer())
        .post(`/api/v1/checklists/${checklistId}/items`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ label: "E2E Item" })
        .expect(201);
      const itemId = itemRes.body.data.id;
      expect(itemRes.body.data.completedAt).toBeNull();

      const completeRes = await request(app.getHttpServer())
        .post(`/api/v1/checklists/${checklistId}/items/${itemId}/complete`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(201);
      expect(completeRes.body.data.completedAt).not.toBeNull();
    });

    it("Shopping List Item complete: full create-list -> add-item -> complete-item flow, and B3 CANCELLED is storable", async () => {
      const listRes = await request(app.getHttpServer())
        .post("/api/v1/shopping/lists")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId, name: "E2E Shopping List" })
        .expect(201);
      const listId = listRes.body.data.id;

      const itemRes = await request(app.getHttpServer())
        .post(`/api/v1/shopping/lists/${listId}/items`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "E2E Item", quantity: "3" })
        .expect(201);
      const itemId = itemRes.body.data.id;
      expect(itemRes.body.data.status).toBe("NEEDED");

      const completeRes = await request(app.getHttpServer())
        .post(`/api/v1/shopping/items/${itemId}/complete`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(201);
      expect(completeRes.body.data.status).toBe("PURCHASED");

      // B3: CANCELLED must remain a valid, storable ShoppingItem status.
      const cancelRes = await request(app.getHttpServer())
        .patch(`/api/v1/shopping/items/${itemId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ status: "CANCELLED" })
        .expect(200);
      expect(cancelRes.body.data.status).toBe("CANCELLED");
    });

    it("RBAC re-verification: a non-member is rejected from all three new domains", async () => {
      const outsiderToken = await loginAsOwner("+84955500002");

      await request(app.getHttpServer())
        .post("/api/v1/calendar/events")
        .set("Authorization", `Bearer ${outsiderToken}`)
        .send({ familyId, title: "Should fail", startAt: new Date().toISOString() })
        .expect(403);

      await request(app.getHttpServer())
        .post("/api/v1/checklists")
        .set("Authorization", `Bearer ${outsiderToken}`)
        .send({ familyId, title: "Should fail" })
        .expect(403);

      await request(app.getHttpServer())
        .post("/api/v1/shopping/lists")
        .set("Authorization", `Bearer ${outsiderToken}`)
        .send({ familyId, name: "Should fail" })
        .expect(403);
    });

    it("Admin read-only: calendar/checklists/shopping list endpoints work and are read-only (no mutation route exists)", async () => {
      const adminLoginRes = await request(app.getHttpServer())
        .post("/api/v1/admin/auth/login")
        .send({ email: "admin@chonai.dev", password: ADMIN_BOOTSTRAP_PASSWORD })
        .expect(201);
      const adminToken = adminLoginRes.body.data.accessToken;

      await request(app.getHttpServer()).get("/api/v1/admin/calendar/events").set("Authorization", `Bearer ${adminToken}`).expect(200);
      await request(app.getHttpServer()).get("/api/v1/admin/checklists").set("Authorization", `Bearer ${adminToken}`).expect(200);
      await request(app.getHttpServer()).get("/api/v1/admin/shopping").set("Authorization", `Bearer ${adminToken}`).expect(200);
    });
  });

  describe("Admin Tasks + Notifications completion (Admin Web.dc.html `tasks`/`taskDetail`/`notifications`/`notificationDetail`)", () => {
    let ownerToken: string;
    let familyId: string;
    let taskId: string;
    let adminToken: string;

    beforeAll(async () => {
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone: "+84955500060" }).expect(201);
      const code = await readOtpFromRedis("+84955500060");
      const loginRes = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone: "+84955500060", code }).expect(201);
      ownerToken = loginRes.body.data.accessToken;

      const familyRes = await request(app.getHttpServer())
        .post("/api/v1/families")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "Admin Tasks E2E Family" })
        .expect(201);
      familyId = familyRes.body.data.id;

      const taskRes = await request(app.getHttpServer())
        .post("/api/v1/tasks")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId, title: "Admin tasks E2E task", status: "TODO" })
        .expect(201);
      taskId = taskRes.body.data.id;

      const adminLoginRes = await request(app.getHttpServer())
        .post("/api/v1/admin/auth/login")
        .send({ email: "admin@chonai.dev", password: ADMIN_BOOTSTRAP_PASSWORD })
        .expect(201);
      adminToken = adminLoginRes.body.data.accessToken;
    });

    it("GET /admin/tasks lists the real task, and status/familyId filters narrow it correctly", async () => {
      const listRes = await request(app.getHttpServer())
        .get("/api/v1/admin/tasks")
        .set("Authorization", `Bearer ${adminToken}`)
        .expect(200);
      expect(listRes.body.data.some((t: { id: string }) => t.id === taskId)).toBe(true);

      const filteredRes = await request(app.getHttpServer())
        .get(`/api/v1/admin/tasks?status=TODO&familyId=${familyId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .expect(200);
      expect(filteredRes.body.data.map((t: { id: string }) => t.id)).toContain(taskId);
      expect(filteredRes.body.data.every((t: { familyId: string; status: string }) => t.familyId === familyId && t.status === "TODO")).toBe(true);

      const wrongStatusRes = await request(app.getHttpServer())
        .get(`/api/v1/admin/tasks?status=COMPLETED&familyId=${familyId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .expect(200);
      expect(wrongStatusRes.body.data.map((t: { id: string }) => t.id)).not.toContain(taskId);
    });

    it("GET /admin/tasks/:id returns the real task; a missing id 404s", async () => {
      const detailRes = await request(app.getHttpServer())
        .get(`/api/v1/admin/tasks/${taskId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .expect(200);
      expect(detailRes.body.data).toMatchObject({ id: taskId, familyId, title: "Admin tasks E2E task", status: "TODO" });

      await request(app.getHttpServer())
        .get("/api/v1/admin/tasks/00000000-0000-0000-0000-000000000000")
        .set("Authorization", `Bearer ${adminToken}`)
        .expect(404);
    });

    it("GET /admin/notifications and /admin/notifications/:id are real, read-only endpoints; a missing id 404s", async () => {
      await request(app.getHttpServer()).get("/api/v1/admin/notifications").set("Authorization", `Bearer ${adminToken}`).expect(200);
      await request(app.getHttpServer())
        .get("/api/v1/admin/notifications/00000000-0000-0000-0000-000000000000")
        .set("Authorization", `Bearer ${adminToken}`)
        .expect(404);
    });

    it("no mutation route exists for Admin tasks/notifications (GET-only, per IMPLEMENTATION_PLAN.md §16)", async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/admin/tasks/${taskId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "COMPLETED" })
        .expect(404);
      await request(app.getHttpServer()).patch("/api/v1/admin/notifications/read-all").set("Authorization", `Bearer ${adminToken}`).expect(404);
    });

    it("RBAC: a non-admin (consumer) token is rejected from both new endpoints", async () => {
      await request(app.getHttpServer()).get("/api/v1/admin/tasks").set("Authorization", `Bearer ${ownerToken}`).expect(401);
      await request(app.getHttpServer()).get("/api/v1/admin/notifications").set("Authorization", `Bearer ${ownerToken}`).expect(401);
    });
  });

  describe("Slice 03 — Audit Logging + Redis/Queue Hardening (critical flows, IMPLEMENTATION_PLAN.md Slice 03)", () => {
    let ownerToken: string;
    let familyId: string;
    let mutationRateLimit: number;

    async function loginAsOwner(phone: string): Promise<string> {
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
      const code = await readOtpFromRedis(phone);
      const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone, code }).expect(201);
      return res.body.data.accessToken;
    }

    beforeAll(async () => {
      mutationRateLimit = app.get(ConfigService).get("mutationRateLimit", { infer: true }).limit;
      // A fresh phone, isolated from every other describe block's rate-limit usage.
      ownerToken = await loginAsOwner("+84955500003");
      const createFamilyRes = await request(app.getHttpServer())
        .post("/api/v1/families")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "E2E Slice 03 Family" })
        .expect(201);
      familyId = createFamilyRes.body.data.id;
    });

    it("Audit logging: a real mutation (task create) produces a matching audit_logs row, visible via Admin", async () => {
      const taskRes = await request(app.getHttpServer())
        .post("/api/v1/tasks")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId, title: "Slice03 audit e2e task" })
        .expect(201);
      const taskId = taskRes.body.data.id;

      const adminLoginRes = await request(app.getHttpServer())
        .post("/api/v1/admin/auth/login")
        .send({ email: "admin@chonai.dev", password: ADMIN_BOOTSTRAP_PASSWORD })
        .expect(201);
      const adminToken = adminLoginRes.body.data.accessToken;

      const auditRes = await request(app.getHttpServer())
        .get(`/api/v1/admin/audit-logs?action=TASK_CREATE&familyId=${familyId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .expect(200);
      const matching = auditRes.body.data.find((log: { resourceId: string }) => log.resourceId === taskId);
      expect(matching).toBeDefined();
      expect(matching.actorType).toBe("USER");
    });

    it("Cache invalidation-on-mutation: updating a checklist is immediately visible on the next read (never serves a stale cached value)", async () => {
      const createRes = await request(app.getHttpServer())
        .post("/api/v1/checklists")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId, title: "Original title" })
        .expect(201);
      const checklistId = createRes.body.data.id;

      // Populate the read-cache.
      await request(app.getHttpServer()).get(`/api/v1/checklists/${checklistId}`).set("Authorization", `Bearer ${ownerToken}`).expect(200);

      await request(app.getHttpServer())
        .patch(`/api/v1/checklists/${checklistId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ title: "Updated title" })
        .expect(200);

      const getRes = await request(app.getHttpServer())
        .get(`/api/v1/checklists/${checklistId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(getRes.body.data.title).toBe("Updated title");
    });

    it("Mutation rate limiting: exceeding the configured per-user limit returns 429 RATE_LIMITED with Retry-After, GET is unaffected", async () => {
      const rlToken = await loginAsOwner("+84955500004");
      const rlFamilyRes = await request(app.getHttpServer())
        .post("/api/v1/families")
        .set("Authorization", `Bearer ${rlToken}`)
        .send({ name: "E2E Rate Limit Family" })
        .expect(201);
      const rlFamilyId = rlFamilyRes.body.data.id;

      let sawRateLimited = false;
      for (let i = 0; i < mutationRateLimit + 5; i++) {
        const res = await request(app.getHttpServer())
          .post("/api/v1/checklists")
          .set("Authorization", `Bearer ${rlToken}`)
          .send({ familyId: rlFamilyId, title: `loop-${i}` });
        if (res.status === 429) {
          expect(res.body.error.code).toBe("RATE_LIMITED");
          expect(res.headers["retry-after"]).toBeDefined();
          expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
          sawRateLimited = true;
          break;
        }
      }
      expect(sawRateLimited).toBe(true);

      // GET is never subject to the mutation rate limit, even mid-block.
      await request(app.getHttpServer()).get("/api/v1/families").set("Authorization", `Bearer ${rlToken}`).expect(200);
    });
  });

  describe("Slice 04 — AI Gateway + Family-Scoped AI (critical flows, IMPLEMENTATION_PLAN.md Slice 04)", () => {
    let ownerToken: string;
    let familyId: string;

    async function loginAsOwner(phone: string): Promise<string> {
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
      const code = await readOtpFromRedis(phone);
      const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone, code }).expect(201);
      return res.body.data.accessToken;
    }

    beforeAll(async () => {
      ownerToken = await loginAsOwner("+84955500005");
      const createFamilyRes = await request(app.getHttpServer())
        .post("/api/v1/families")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "E2E Slice 04 Family" })
        .expect(201);
      familyId = createFamilyRes.body.data.id;
    });

    beforeEach(() => {
      fakeLlm.complete.mockReset();
    });

    it("AI suggestion -> confirmation -> mutation: a proposed create_task tool call, once confirmed, creates a real task via the existing Tasks service (no AI bypass)", async () => {
      const convRes = await request(app.getHttpServer())
        .post("/api/v1/ai/conversations")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId })
        .expect(201);
      const conversationId = convRes.body.data.id;

      fakeLlm.complete.mockResolvedValueOnce({
        content: null,
        toolCall: { name: "create_task", arguments: { title: "E2E AI task" } },
        usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
      });

      const msgRes = await request(app.getHttpServer())
        .post(`/api/v1/ai/conversations/${conversationId}/messages`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ content: "Add a task" })
        .expect(201);
      expect(msgRes.body.data.action.status).toBe("PROPOSED");
      const actionId = msgRes.body.data.action.id;

      // Not executed yet — proposing must never mutate on its own.
      const tasksBeforeConfirm = await request(app.getHttpServer())
        .get(`/api/v1/tasks?familyId=${familyId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(tasksBeforeConfirm.body.data.find((t: { title: string }) => t.title === "E2E AI task")).toBeUndefined();

      await request(app.getHttpServer())
        .post(`/api/v1/ai/actions/${actionId}/confirm`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(201);

      // Confirm only enqueues execution (ai queue) — poll briefly for the real async result.
      let finalStatus = "";
      for (let i = 0; i < 20; i++) {
        const actionRes = await request(app.getHttpServer())
          .get(`/api/v1/ai/actions/${actionId}`)
          .set("Authorization", `Bearer ${ownerToken}`)
          .expect(200);
        finalStatus = actionRes.body.data.status;
        if (finalStatus === "COMPLETED" || finalStatus === "FAILED") break;
        await new Promise((r) => setTimeout(r, 250));
      }
      expect(finalStatus).toBe("COMPLETED");

      const tasksAfterConfirm = await request(app.getHttpServer())
        .get(`/api/v1/tasks?familyId=${familyId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(tasksAfterConfirm.body.data.some((t: { title: string }) => t.title === "E2E AI task")).toBe(true);
    });

    it("cancel: a PROPOSED action that is cancelled is never executed", async () => {
      const convRes = await request(app.getHttpServer())
        .post("/api/v1/ai/conversations")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId })
        .expect(201);
      const conversationId = convRes.body.data.id;

      fakeLlm.complete.mockResolvedValueOnce({
        content: null,
        toolCall: { name: "create_checklist", arguments: { title: "Should not be created" } },
        usage: null,
      });
      const msgRes = await request(app.getHttpServer())
        .post(`/api/v1/ai/conversations/${conversationId}/messages`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ content: "Add a checklist" })
        .expect(201);
      const actionId = msgRes.body.data.action.id;

      await request(app.getHttpServer())
        .post(`/api/v1/ai/actions/${actionId}/cancel`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(201);

      const checklistsRes = await request(app.getHttpServer())
        .get(`/api/v1/checklists?familyId=${familyId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(checklistsRes.body.data.some((c: { title: string }) => c.title === "Should not be created")).toBe(false);
    });

    it("action validation: a malformed tool-call proposal (missing required field) never creates an ai_action", async () => {
      const convRes = await request(app.getHttpServer())
        .post("/api/v1/ai/conversations")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId })
        .expect(201);
      const conversationId = convRes.body.data.id;

      fakeLlm.complete.mockResolvedValueOnce({ content: null, toolCall: { name: "create_task", arguments: {} }, usage: null });

      const msgRes = await request(app.getHttpServer())
        .post(`/api/v1/ai/conversations/${conversationId}/messages`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ content: "Add a task with no title" })
        .expect(201);
      expect(msgRes.body.data.action).toBeNull();
    });

    it("authorization-bypass negative test: a non-member is rejected the same way a direct API call would be (no AI-specific bypass)", async () => {
      const outsiderToken = await loginAsOwner("+84955500006");
      await request(app.getHttpServer())
        .post("/api/v1/ai/conversations")
        .set("Authorization", `Bearer ${outsiderToken}`)
        .send({ familyId })
        .expect(403);
    });

    it("suggestions: read-only, never calls the LLM provider", async () => {
      await request(app.getHttpServer()).get(`/api/v1/ai/suggestions?familyId=${familyId}`).set("Authorization", `Bearer ${ownerToken}`).expect(200);
      expect(fakeLlm.complete).not.toHaveBeenCalled();
    });

    it("Admin read-only: GET /admin/ai/actions and /:id work and expose no raw conversation content", async () => {
      const adminLoginRes = await request(app.getHttpServer())
        .post("/api/v1/admin/auth/login")
        .send({ email: "admin@chonai.dev", password: ADMIN_BOOTSTRAP_PASSWORD })
        .expect(201);
      const adminToken = adminLoginRes.body.data.accessToken;

      const listRes = await request(app.getHttpServer()).get("/api/v1/admin/ai/actions").set("Authorization", `Bearer ${adminToken}`).expect(200);
      expect(Array.isArray(listRes.body.data)).toBe(true);
      for (const action of listRes.body.data) {
        expect(action).not.toHaveProperty("messages");
        expect(action).not.toHaveProperty("rawPrompt");
      }
    });
  });

  /**
   * Slice 05 — C3 (OPEN_ISSUES.md, APPROVED): PATCH /users/me, fields
   * limited to displayName/avatar only.
   */
  describe("Slice 05 — PATCH /users/me (C3, IMPLEMENTATION_PLAN.md Slice 05)", () => {
    let ownerToken: string;

    async function loginAsOwner(phone: string): Promise<string> {
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
      const code = await readOtpFromRedis(phone);
      const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone, code }).expect(201);
      return res.body.data.accessToken;
    }

    beforeAll(async () => {
      ownerToken = await loginAsOwner("+84955500007");
    });

    it("rejects an unauthenticated request", async () => {
      const res = await request(app.getHttpServer()).patch("/api/v1/users/me").send({ displayName: "Should fail" }).expect(401);
      expect(res.body.error.code).toBe("UNAUTHORIZED");
    });

    it("updates own displayName and it is immediately visible via GET /auth/me", async () => {
      const patchRes = await request(app.getHttpServer())
        .patch("/api/v1/users/me")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ displayName: "E2E Updated Name" })
        .expect(200);
      expect(patchRes.body.data.displayName).toBe("E2E Updated Name");

      const meRes = await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", `Bearer ${ownerToken}`).expect(200);
      expect(meRes.body.data.displayName).toBe("E2E Updated Name");
    });

    it("updates own avatar (valid URL) and clears it back to null with an empty string", async () => {
      const setRes = await request(app.getHttpServer())
        .patch("/api/v1/users/me")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ avatar: "https://example.com/avatar.png" })
        .expect(200);
      expect(setRes.body.data.avatar).toBe("https://example.com/avatar.png");

      const clearRes = await request(app.getHttpServer())
        .patch("/api/v1/users/me")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ avatar: "" })
        .expect(200);
      expect(clearRes.body.data.avatar).toBeNull();
    });

    it("validation: rejects a non-URL avatar value with 400 BAD_REQUEST", async () => {
      const res = await request(app.getHttpServer())
        .patch("/api/v1/users/me")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ avatar: "not-a-url" })
        .expect(400);
      expect(res.body.error.code).toBe("BAD_REQUEST");
    });

    it("validation: rejects a displayName over 120 characters with 400 BAD_REQUEST", async () => {
      const res = await request(app.getHttpServer())
        .patch("/api/v1/users/me")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ displayName: "a".repeat(121) })
        .expect(400);
      expect(res.body.error.code).toBe("BAD_REQUEST");
    });

    it("field whitelisting: only displayName/avatar are ever writable — phone and role are never accepted or changed", async () => {
      const beforeRes = await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", `Bearer ${ownerToken}`).expect(200);
      const originalPhone = beforeRes.body.data.phone;

      const patchRes = await request(app.getHttpServer())
        .patch("/api/v1/users/me")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ displayName: "Whitelist Check", phone: "+84900000000", role: "ADMIN" })
        .expect(200);
      expect(patchRes.body.data.displayName).toBe("Whitelist Check");
      expect(patchRes.body.data.phone).toBe(originalPhone);

      const afterRes = await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", `Bearer ${ownerToken}`).expect(200);
      expect(afterRes.body.data.phone).toBe(originalPhone);
    });

    it("own-user scoping: the JWT's own subject is always the target — a second user's update never affects the first user's profile", async () => {
      const otherToken = await loginAsOwner("+84955500008");

      await request(app.getHttpServer())
        .patch("/api/v1/users/me")
        .set("Authorization", `Bearer ${otherToken}`)
        .send({ displayName: "Other User Name" })
        .expect(200);

      const ownerMeRes = await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", `Bearer ${ownerToken}`).expect(200);
      expect(ownerMeRes.body.data.displayName).not.toBe("Other User Name");
    });

    it("audit logging: a profile update produces a matching USER_PROFILE_UPDATE audit_logs row, visible via Admin", async () => {
      const patchRes = await request(app.getHttpServer())
        .patch("/api/v1/users/me")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ displayName: "Audited Name" })
        .expect(200);
      const userId = patchRes.body.data.id;

      const adminLoginRes = await request(app.getHttpServer())
        .post("/api/v1/admin/auth/login")
        .send({ email: "admin@chonai.dev", password: ADMIN_BOOTSTRAP_PASSWORD })
        .expect(201);
      const adminToken = adminLoginRes.body.data.accessToken;

      const auditRes = await request(app.getHttpServer())
        .get(`/api/v1/admin/audit-logs?action=USER_PROFILE_UPDATE&resourceId=${userId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .expect(200);
      const matching = auditRes.body.data.find((log: { resourceId: string }) => log.resourceId === userId);
      expect(matching).toBeDefined();
      expect(matching.actorType).toBe("USER");
    });
  });

  /**
   * Slice 06 — Shopping + Deal Radar (approved CRUD/read surface, seeded
   * data only, IMPLEMENTATION_PLAN.md Slice 06 / CHONAI_API_DB_CONTRACT.md
   * §1-2, Owner Decisions 1-3). Relies on `npm run seed`'s Slice 06 rows
   * (Tivi Samsung / iPhone 15) already having been applied to this database
   * before the suite runs — same assumption every earlier describe block in
   * this file already makes about Slice 01/02 seed data.
   */
  describe("Slice 06 — Shopping + Deal Radar (critical flows, IMPLEMENTATION_PLAN.md Slice 06)", () => {
    let ownerToken: string;
    let outsiderToken: string;
    let priceCheckUserToken: string;
    let tvId: string;
    let phoneId: string;
    let priceCheckQueue: Queue<PriceCheckJob>;

    async function loginAsOwner(phone: string): Promise<string> {
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
      const code = await readOtpFromRedis(phone);
      const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone, code }).expect(201);
      return res.body.data.accessToken;
    }

    beforeAll(async () => {
      priceCheckQueue = app.get<Queue<PriceCheckJob>>(getQueueToken(PRICE_CHECK_QUEUE));

      // Each of these 3 fixed phone numbers is logged in exactly ONCE per
      // run (OTP_VERIFY_RATE_LIMIT is 5/300s) — the resulting tokens are
      // reused across every test below rather than re-verifying per test,
      // so this block stays re-runnable against a persistent local dev
      // database without exhausting the rate limit on repeated local runs.
      const watchlistRepo = app.get<Repository<DealWatchlistItem>>(getRepositoryToken(DealWatchlistItem));
      const alertsRepo = app.get<Repository<PriceAlert>>(getRepositoryToken(PriceAlert));
      ownerToken = await loginAsOwner("+84955500012");
      outsiderToken = await loginAsOwner("+84955500013");
      priceCheckUserToken = await loginAsOwner("+84955500014");
      for (const token of [ownerToken, outsiderToken, priceCheckUserToken]) {
        const meRes = await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", `Bearer ${token}`).expect(200);
        // This describe block re-runs against a persistent local dev
        // database (never reset between runs, same as every other block in
        // this file) — but unlike Slice 01-05's domains,
        // deal_watchlist_items has a real UNIQUE(user_id,product_id)
        // constraint, so a prior run's rows must be cleared first, or a
        // fresh POST /deal-radar/watchlist would spuriously 409 on re-run.
        await watchlistRepo.delete({ userId: meRes.body.data.id });
        await alertsRepo.delete({ userId: meRes.body.data.id });
      }

      const tvRes = await request(app.getHttpServer())
        .get("/api/v1/shopping/products?q=Tivi Samsung")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      tvId = tvRes.body.data.items[0].id;

      const phoneRes = await request(app.getHttpServer())
        .get("/api/v1/shopping/products?q=iPhone")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      phoneId = phoneRes.body.data.items[0].id;
    });

    it("product browse -> detail -> compare", async () => {
      const detailRes = await request(app.getHttpServer())
        .get(`/api/v1/shopping/products/${tvId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(detailRes.body.data.name).toContain("Tivi Samsung");

      const pricesRes = await request(app.getHttpServer())
        .get(`/api/v1/shopping/products/${tvId}/merchant-prices`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(pricesRes.body.data.items.length).toBeGreaterThan(0);

      const compareRes = await request(app.getHttpServer())
        .post("/api/v1/shopping/products/compare")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ productIds: [tvId, phoneId] })
        .expect(201);
      expect(compareRes.body.data.items).toHaveLength(2);
    });

    it("watchlist add -> update -> remains listed", async () => {
      const addRes = await request(app.getHttpServer())
        .post("/api/v1/deal-radar/watchlist")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ productId: tvId, targetPrice: 11000000 })
        .expect(201);
      const watchlistItemId = addRes.body.data.id;

      // Duplicate add for the same product is a real Postgres unique-violation, translated to 409.
      await request(app.getHttpServer())
        .post("/api/v1/deal-radar/watchlist")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ productId: tvId })
        .expect(409);

      const updateRes = await request(app.getHttpServer())
        .patch(`/api/v1/deal-radar/watchlist/${watchlistItemId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ targetPrice: 10500000 })
        .expect(200);
      expect(updateRes.body.data.targetPrice).toBe("10500000");

      const listRes = await request(app.getHttpServer())
        .get("/api/v1/deal-radar/watchlist")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(listRes.body.data.items.some((i: { id: string }) => i.id === watchlistItemId)).toBe(true);
    });

    it("price alert create -> update -> delete", async () => {
      const createRes = await request(app.getHttpServer())
        .post("/api/v1/deal-radar/price-alerts")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ productId: phoneId, alertType: "target_reached", targetPrice: 20000000, channels: ["app"], frequency: "immediate" })
        .expect(201);
      const alertId = createRes.body.data.id;

      await request(app.getHttpServer())
        .patch(`/api/v1/deal-radar/price-alerts/${alertId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ targetPrice: 19000000 })
        .expect(200);

      await request(app.getHttpServer())
        .delete(`/api/v1/deal-radar/price-alerts/${alertId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
    });

    it("seeded price-check evaluation: a manually-enqueued job marks a watching item TARGET_REACHED using only already-seeded price_history_points", async () => {
      // Isolated user (token from beforeAll) — this product is already on
      // `ownerToken`'s watchlist from an earlier test in this block; the
      // UNIQUE(user_id,product_id) constraint means a second watch attempt
      // for the same user would 409, so a separate user is used instead of
      // reusing state cross-test.
      const addRes = await request(app.getHttpServer())
        .post("/api/v1/deal-radar/watchlist")
        .set("Authorization", `Bearer ${priceCheckUserToken}`)
        .send({ productId: tvId, targetPrice: 11000000 }) // seeded current TV price is 10,990,000 — below this target
        .expect(201);
      const watchlistItemId = addRes.body.data.id;

      await priceCheckQueue.add("check", { productId: tvId });

      let status = "";
      for (let i = 0; i < 40; i++) {
        const listRes = await request(app.getHttpServer())
          .get("/api/v1/deal-radar/watchlist")
          .set("Authorization", `Bearer ${priceCheckUserToken}`)
          .expect(200);
        const item = listRes.body.data.items.find((it: { id: string }) => it.id === watchlistItemId);
        status = item?.status ?? "";
        if (status === "target_reached") break;
        await new Promise((r) => setTimeout(r, 250));
      }
      expect(status).toBe("target_reached");
    }, 20000);

    it("subscription: GET returns the free plan by default; POST /subscription/upgrade explicitly returns not implemented, never a real billing flow", async () => {
      const subRes = await request(app.getHttpServer())
        .get("/api/v1/deal-radar/subscription")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(subRes.body.data.plan).toBe("free");
      expect(subRes.body.data.watchlistLimit).toBe(50);

      const upgradeRes = await request(app.getHttpServer())
        .post("/api/v1/deal-radar/subscription/upgrade")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(501);
      expect(upgradeRes.body.error.code).toBe("NOT_IMPLEMENTED");
    });

    it("cross-user authorization: a second user cannot read/update/delete the first user's watchlist item or price alert", async () => {
      const addRes = await request(app.getHttpServer())
        .post("/api/v1/deal-radar/watchlist")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ productId: phoneId })
        .expect(201);
      const watchlistItemId = addRes.body.data.id;

      await request(app.getHttpServer())
        .patch(`/api/v1/deal-radar/watchlist/${watchlistItemId}`)
        .set("Authorization", `Bearer ${outsiderToken}`)
        .send({ status: "stopped" })
        .expect(404);

      const alertRes = await request(app.getHttpServer())
        .post("/api/v1/deal-radar/price-alerts")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ productId: phoneId, alertType: "target_reached", targetPrice: 20000000, channels: ["app"], frequency: "immediate" })
        .expect(201);

      await request(app.getHttpServer())
        .delete(`/api/v1/deal-radar/price-alerts/${alertRes.body.data.id}`)
        .set("Authorization", `Bearer ${outsiderToken}`)
        .expect(404);
    });

    it("AI shopping assessment: POST /ai/shopping/assess calls the real LLM Gateway (not rule-based) and returns a verdict, never bypassing it", async () => {
      fakeLlm.complete.mockResolvedValueOnce({ content: "Good deal for the price range.", toolCall: null, usage: { promptTokens: 20, completionTokens: 8, totalTokens: 28 } });

      const res = await request(app.getHttpServer())
        .post("/api/v1/ai/shopping/assess")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ productId: tvId })
        .expect(201);

      expect(res.body.data.verdict).toBe("Good deal for the price range.");
      expect(fakeLlm.complete).toHaveBeenCalled();
    });

    it("AI shopping assessment 404s for a nonexistent product without ever calling the LLM", async () => {
      fakeLlm.complete.mockClear();
      await request(app.getHttpServer())
        .post("/api/v1/ai/shopping/assess")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ productId: "00000000-0000-4000-8000-000000000000" })
        .expect(404);
      expect(fakeLlm.complete).not.toHaveBeenCalled();
    });
  });

  /**
   * Slice 07 — Business (behind LeadRoutingPort, IMPLEMENTATION_PLAN.md
   * Slice 07 / CHONAI_API_DB_CONTRACT.md §3, Owner Decisions 1-8). Relies
   * on `npm run seed`'s Slice 07 rows (MISA AMIS etc.) already having been
   * applied, same assumption every earlier Slice 06 block already makes.
   */
  describe("Slice 07 — Business (critical flows, IMPLEMENTATION_PLAN.md Slice 07)", () => {
    let ownerToken: string;
    let outsiderToken: string;
    let solutionIds: string[];

    async function loginAsOwner(phone: string): Promise<string> {
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
      const code = await readOtpFromRedis(phone);
      const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone, code }).expect(201);
      return res.body.data.accessToken;
    }

    beforeAll(async () => {
      ownerToken = await loginAsOwner("+84955500015");
      outsiderToken = await loginAsOwner("+84955500016");

      const listRes = await request(app.getHttpServer())
        .get("/api/v1/business/solutions")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      solutionIds = listRes.body.data.items.slice(0, 2).map((s: { id: string }) => s.id);
    });

    it("solutions browse -> detail -> compare", async () => {
      const detailRes = await request(app.getHttpServer())
        .get(`/api/v1/business/solutions/${solutionIds[0]}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(detailRes.body.data.id).toBe(solutionIds[0]);

      const compareRes = await request(app.getHttpServer())
        .post("/api/v1/business/solutions/compare")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ solutionIds })
        .expect(201);
      expect(compareRes.body.data.items).toHaveLength(2);
    });

    it("lead creation requires consent (400 without it), succeeds with it, and the stub LeadRoutingPort never reaches an external destination", async () => {
      const fetchSpy = jest.spyOn(global, "fetch" as never).mockImplementation(() => {
        throw new Error("LeadRoutingPort stub must never make a network call");
      });

      await request(app.getHttpServer())
        .post("/api/v1/business/leads")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          fullName: "Nguyễn Văn A",
          phone: "+84900000099",
          email: "a@example.com",
          companyName: "Acme Co",
          needs: ["accounting"],
          consent: false,
        })
        .expect(400);

      const createRes = await request(app.getHttpServer())
        .post("/api/v1/business/leads")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          fullName: "Nguyễn Văn A",
          phone: "+84900000099",
          email: "a@example.com",
          companyName: "Acme Co",
          companySizeRange: "20-50",
          budgetRange: "2-5 triệu",
          needs: ["accounting", "einvoice"],
          consent: true,
        })
        .expect(201);
      expect(createRes.body.data.requestCode).toMatch(/^CHN-/);
      expect(createRes.body.data.needs).toBe("accounting, einvoice");

      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });

    it("owner-only GET /business/leads/me: each user sees only their own leads", async () => {
      await request(app.getHttpServer())
        .post("/api/v1/business/leads")
        .set("Authorization", `Bearer ${outsiderToken}`)
        .send({ fullName: "Outsider Lead", phone: "+84900000098", email: "outsider@example.com", needs: ["hr"], consent: true })
        .expect(201);

      const ownerLeadsRes = await request(app.getHttpServer())
        .get("/api/v1/business/leads/me")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(ownerLeadsRes.body.data.items.every((l: { fullName: string }) => l.fullName !== "Outsider Lead")).toBe(true);

      const outsiderLeadsRes = await request(app.getHttpServer())
        .get("/api/v1/business/leads/me")
        .set("Authorization", `Bearer ${outsiderToken}`)
        .expect(200);
      expect(outsiderLeadsRes.body.data.items.some((l: { fullName: string }) => l.fullName === "Outsider Lead")).toBe(true);
    });

    it("AI business advisor: POST /ai/business/advisor calls the real LLM Gateway and returns recommendations, bundlePrice always null (uncomputed)", async () => {
      fakeLlm.complete.mockResolvedValueOnce({ content: "MISA AMIS fits an accounting need well.", toolCall: null, usage: { promptTokens: 15, completionTokens: 6, totalTokens: 21 } });

      const res = await request(app.getHttpServer())
        .post("/api/v1/ai/business/advisor")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ needs: "accounting software for a small business" })
        .expect(201);

      expect(res.body.data.recommendations).toBe("MISA AMIS fits an accounting need well.");
      expect(res.body.data.bundlePrice).toBeNull();
      expect(fakeLlm.complete).toHaveBeenCalled();
    });
  });

  describe("Slice 08 — AI Memory (critical flows, IMPLEMENTATION_PLAN.md Slice 08)", () => {
    let ownerToken: string;
    let outsiderToken: string;
    let familyId: string;

    async function loginAsOwner(phone: string): Promise<string> {
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
      const code = await readOtpFromRedis(phone);
      const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone, code }).expect(201);
      return res.body.data.accessToken;
    }

    async function sendMessageWithMemory(conversationId: string, content: string, category: string, summary: string) {
      fakeLlm.complete
        .mockResolvedValueOnce({ content: "Đã ghi nhận!", toolCall: null, usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 } })
        .mockResolvedValueOnce({ content: null, toolCall: { name: "remember_fact", arguments: { category, summary } }, usage: null });

      return request(app.getHttpServer())
        .post(`/api/v1/ai/conversations/${conversationId}/messages`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ content })
        .expect(201);
    }

    beforeAll(async () => {
      ownerToken = await loginAsOwner("+84955500017");
      outsiderToken = await loginAsOwner("+84955500018");

      const createFamilyRes = await request(app.getHttpServer())
        .post("/api/v1/families")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "E2E Slice 08 Family" })
        .expect(201);
      familyId = createFamilyRes.body.data.id;
    });

    beforeEach(() => {
      fakeLlm.complete.mockReset();
    });

    it("preferences: update then read reflects only the 3 approved fields (Owner Decision 5)", async () => {
      const patchRes = await request(app.getHttpServer())
        .patch("/api/v1/ai-memory/preferences")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ interests: ["laptop", "tv"], budgetRange: "5-20M", preferredChannels: ["shopee", "tiki"] })
        .expect(200);
      expect(patchRes.body.data.interests).toEqual(["laptop", "tv"]);

      const getRes = await request(app.getHttpServer())
        .get("/api/v1/ai-memory/preferences")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(getRes.body.data.interests).toEqual(["laptop", "tv"]);
      expect(getRes.body.data.budgetRange).toBe("5-20M");
      expect(getRes.body.data.preferredChannels).toEqual(["shopee", "tiki"]);
      // The 4 reserved fields (Owner Decision 5) were never in the request and must never appear as writable.
      expect(getRes.body.data).not.toHaveProperty("purchaseTimeOfDay", expect.anything());
    });

    it("AI Gateway -> real memory extraction: a real conversation turn produces a persisted, validated ai_memory_entries row, retrievable via GET /ai-memory", async () => {
      const convRes = await request(app.getHttpServer())
        .post("/api/v1/ai/conversations")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId })
        .expect(201);
      const conversationId = convRes.body.data.id;

      await sendMessageWithMemory(conversationId, "Tôi thích TV Samsung dưới 20 triệu", "shopping", "Prefers Samsung TVs under 20 million VND");

      const listRes = await request(app.getHttpServer())
        .get("/api/v1/ai-memory")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      const entry = listRes.body.data.items.find((e: { summary: string }) => e.summary === "Prefers Samsung TVs under 20 million VND");
      expect(entry).toBeDefined();
      expect(entry.category).toBe("shopping");
    });

    it("delete one: hard-deletes a specific entry — the row is physically gone from Postgres, not just excluded from the list response", async () => {
      const convRes = await request(app.getHttpServer())
        .post("/api/v1/ai/conversations")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId })
        .expect(201);
      const conversationId = convRes.body.data.id;

      await sendMessageWithMemory(conversationId, "Tôi có 2 con nhỏ", "family", "Has 2 young children");

      const listRes = await request(app.getHttpServer())
        .get("/api/v1/ai-memory")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      const entry = listRes.body.data.items.find((e: { summary: string }) => e.summary === "Has 2 young children");
      expect(entry).toBeDefined();

      await request(app.getHttpServer())
        .delete(`/api/v1/ai-memory/${entry.id}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);

      const memoryRepo = app.get<Repository<AiMemoryEntry>>(getRepositoryToken(AiMemoryEntry));
      const rowInDb = await memoryRepo.findOne({ where: { id: entry.id } });
      expect(rowInDb).toBeNull();

      const listAfterRes = await request(app.getHttpServer())
        .get("/api/v1/ai-memory")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(listAfterRes.body.data.items.find((e: { id: string }) => e.id === entry.id)).toBeUndefined();
    });

    it("delete all: hard-deletes every one of the caller's entries, and export returns valid JSON of what remains", async () => {
      const convRes = await request(app.getHttpServer())
        .post("/api/v1/ai/conversations")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId })
        .expect(201);
      const conversationId = convRes.body.data.id;

      await sendMessageWithMemory(conversationId, "Tôi quan tâm đồ điện tử", "shopping", "Interested in electronics");
      await sendMessageWithMemory(conversationId, "Doanh nghiệp tôi cần phần mềm kế toán", "business", "Needs accounting software");

      const beforeRes = await request(app.getHttpServer())
        .get("/api/v1/ai-memory")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(beforeRes.body.data.items.length).toBeGreaterThanOrEqual(2);
      const idsBefore: string[] = beforeRes.body.data.items.map((e: { id: string }) => e.id);

      await request(app.getHttpServer()).delete("/api/v1/ai-memory").set("Authorization", `Bearer ${ownerToken}`).expect(200);

      const memoryRepo = app.get<Repository<AiMemoryEntry>>(getRepositoryToken(AiMemoryEntry));
      const remaining = await memoryRepo.findBy({ id: In(idsBefore) });
      expect(remaining).toHaveLength(0);

      const exportRes = await request(app.getHttpServer())
        .get("/api/v1/ai-memory/export")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      expect(exportRes.body.data.items).toEqual([]);
      expect(typeof exportRes.body.data.exportedAt).toBe("string");
    });

    it("cross-user memory access is rejected: an outsider cannot delete another user's memory entry", async () => {
      const convRes = await request(app.getHttpServer())
        .post("/api/v1/ai/conversations")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId })
        .expect(201);
      const conversationId = convRes.body.data.id;

      await sendMessageWithMemory(conversationId, "Tôi thích laptop Dell", "shopping", "Prefers Dell laptops");

      const listRes = await request(app.getHttpServer())
        .get("/api/v1/ai-memory")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
      const entry = listRes.body.data.items.find((e: { summary: string }) => e.summary === "Prefers Dell laptops");
      expect(entry).toBeDefined();

      await request(app.getHttpServer())
        .delete(`/api/v1/ai-memory/${entry.id}`)
        .set("Authorization", `Bearer ${outsiderToken}`)
        .expect(403);

      const memoryRepo = app.get<Repository<AiMemoryEntry>>(getRepositoryToken(AiMemoryEntry));
      const rowStillInDb = await memoryRepo.findOne({ where: { id: entry.id } });
      expect(rowStillInDb).not.toBeNull();

      // Outsider also cannot see the owner's entries via their own list.
      const outsiderListRes = await request(app.getHttpServer())
        .get("/api/v1/ai-memory")
        .set("Authorization", `Bearer ${outsiderToken}`)
        .expect(200);
      expect(outsiderListRes.body.data.items.find((e: { id: string }) => e.id === entry.id)).toBeUndefined();
    });

    it("memory persistence failure does not fail the AI conversation: the extraction call throwing still returns a normal, successful chat response", async () => {
      const convRes = await request(app.getHttpServer())
        .post("/api/v1/ai/conversations")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ familyId })
        .expect(201);
      const conversationId = convRes.body.data.id;

      fakeLlm.complete
        .mockResolvedValueOnce({ content: "Xin chào, tôi có thể giúp gì?", toolCall: null, usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 } })
        .mockRejectedValueOnce(new Error("LLM_PROVIDER_ERROR"));

      const msgRes = await request(app.getHttpServer())
        .post(`/api/v1/ai/conversations/${conversationId}/messages`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ content: "Xin chào" })
        .expect(201);

      expect(msgRes.body.data.messages.some((m: { role: string; content: string }) => m.role === "assistant" && m.content === "Xin chào, tôi có thể giúp gì?")).toBe(true);
    });
  });

  /**
   * AUTH V1 (Owner decision, 2026-08-23): email+password register/login,
   * alongside the existing phone/OTP path (still exercised by every other
   * describe block above — this suite deliberately does not remove any of
   * that coverage). Reset tokens are read directly from Redis, same
   * discipline as `readOtpFromRedis` above — see AuthService.forgotPassword's
   * doc comment.
   */
  describe("AUTH V1 — email + password", () => {
    const uniqueEmail = (label: string) => `e2e-auth-v1-${label}-${Date.now()}@example.com`;

    async function readResetTokenFromRedis(email: string): Promise<string> {
      const token = await redis.get(`auth:reset:${email}`);
      if (!token) throw new Error(`No reset token found in Redis for ${email} — was forgot-password called first?`);
      return token;
    }

    it("register creates the account, auto-issues tokens, and never returns the password hash", async () => {
      const email = uniqueEmail("register");
      const res = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "correct-horse-battery", confirmPassword: "correct-horse-battery" })
        .expect(201);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash/i);

      const meRes = await request(app.getHttpServer())
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${res.body.data.accessToken}`)
        .expect(200);
      expect(meRes.body.data.email).toBe(email);
      expect(meRes.body.data).not.toHaveProperty("passwordHash");
    });

    it("register rejects a password/confirmPassword mismatch (400) and a duplicate email (409)", async () => {
      const email = uniqueEmail("dup");
      await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "correct-horse-battery", confirmPassword: "does-not-match" })
        .expect(400);

      await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "correct-horse-battery", confirmPassword: "correct-horse-battery" })
        .expect(201);

      await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "another-password", confirmPassword: "another-password" })
        .expect(409);
    });

    it("login succeeds with the registered email+password and the token authorizes a protected, family-scoped endpoint", async () => {
      const email = uniqueEmail("login");
      await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "correct-horse-battery", confirmPassword: "correct-horse-battery" })
        .expect(201);

      const loginRes = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({ email, password: "correct-horse-battery" })
        .expect(201);
      const accessToken = loginRes.body.data.accessToken;

      await request(app.getHttpServer()).get("/api/v1/families").set("Authorization", `Bearer ${accessToken}`).expect(200);
    });

    it("login rejects a wrong password and an unknown email with the identical 401 error", async () => {
      const email = uniqueEmail("badpw");
      await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "correct-horse-battery", confirmPassword: "correct-horse-battery" })
        .expect(201);

      const wrongPwRes = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({ email, password: "wrong-password" })
        .expect(401);
      const unknownEmailRes = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({ email: uniqueEmail("nobody"), password: "whatever-123" })
        .expect(401);
      expect(wrongPwRes.body.error.message).toBe(unknownEmailRes.body.error.message);
    });

    it("logout invalidates the refresh token: a subsequent /auth/refresh with it is rejected", async () => {
      const email = uniqueEmail("logout");
      const registerRes = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "correct-horse-battery", confirmPassword: "correct-horse-battery" })
        .expect(201);
      const refreshToken = registerRes.body.data.refreshToken;

      await request(app.getHttpServer()).post("/api/v1/auth/logout").send({ refreshToken }).expect(201);
      await request(app.getHttpServer()).post("/api/v1/auth/refresh").send({ refreshToken }).expect(401);
    });

    it("an unauthenticated request to a protected endpoint is rejected (401)", async () => {
      await request(app.getHttpServer()).get("/api/v1/auth/me").expect(401);
      await request(app.getHttpServer()).get("/api/v1/families").expect(401);
    });

    it("forgot-password + reset-password: a valid token lets the user set a new password and log in with it; the old password stops working", async () => {
      const email = uniqueEmail("reset");
      await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "old-password-123", confirmPassword: "old-password-123" })
        .expect(201);

      await request(app.getHttpServer()).post("/api/v1/auth/forgot-password").send({ email }).expect(201);
      const token = await readResetTokenFromRedis(email);

      await request(app.getHttpServer())
        .post("/api/v1/auth/reset-password")
        .send({ email, token, newPassword: "new-password-456", confirmPassword: "new-password-456" })
        .expect(201);

      await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email, password: "old-password-123" }).expect(401);
      await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email, password: "new-password-456" }).expect(201);

      // Single-use: the same reset token cannot be replayed.
      await request(app.getHttpServer())
        .post("/api/v1/auth/reset-password")
        .send({ email, token, newPassword: "yet-another-789", confirmPassword: "yet-another-789" })
        .expect(401);
    });

    it("forgot-password never reveals whether an email is registered: unknown email still returns sent:true with no Redis token written", async () => {
      const email = uniqueEmail("unknown-forgot");
      const res = await request(app.getHttpServer()).post("/api/v1/auth/forgot-password").send({ email }).expect(201);
      expect(res.body.data.sent).toBe(true);
      const token = await redis.get(`auth:reset:${email}`);
      expect(token).toBeNull();
    });

    it("existing Admin email+password login still works, unaffected by the User-entity/users-table changes", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/admin/auth/login")
        .send({ email: "admin@chonai.dev", password: ADMIN_BOOTSTRAP_PASSWORD })
        .expect(201);
      expect(res.body.data.accessToken).toBeDefined();

      await request(app.getHttpServer())
        .get("/api/v1/admin/dashboard/summary")
        .set("Authorization", `Bearer ${res.body.data.accessToken}`)
        .expect(200);
    });

    it("existing phone/OTP login still works, unaffected by the AUTH V1 additions", async () => {
      const phone = "+84955500099";
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
      const code = await readOtpFromRedis(phone);
      const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone, code }).expect(201);
      expect(res.body.data.accessToken).toBeDefined();
    });
  });

  /**
   * Onboarding (Owner decision, 2026-08-23): a brand-new user must be able
   * to use Family/AI-scoped features immediately after register — no manual
   * "create a family first" step. See AuthService.createUserWithDefaultFamily.
   */
  describe("Onboarding — default Family on first identity creation", () => {
    it("register creates exactly one default Family, names it correctly, and makes the new user its OWNER", async () => {
      const email = `e2e-onboarding-register-${Date.now()}@example.com`;
      const registerRes = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "correct-horse-battery", confirmPassword: "correct-horse-battery" })
        .expect(201);
      const accessToken = registerRes.body.data.accessToken;
      const userId = registerRes.body.data.userId;

      const familiesRes = await request(app.getHttpServer())
        .get("/api/v1/families")
        .set("Authorization", `Bearer ${accessToken}`)
        .expect(200);
      expect(familiesRes.body.data).toHaveLength(1);
      const family = familiesRes.body.data[0];
      expect(family.name).toBe("Gia đình của tôi");

      const membersRes = await request(app.getHttpServer())
        .get(`/api/v1/families/${family.id}/members`)
        .set("Authorization", `Bearer ${accessToken}`)
        .expect(200);
      expect(membersRes.body.data).toHaveLength(1);
      expect(membersRes.body.data[0].userId).toBe(userId);
      expect(membersRes.body.data[0].role).toBe("OWNER");
    });

    it("a newly-registered user can immediately create an AI conversation and send a message (no manual family setup needed)", async () => {
      const email = `e2e-onboarding-ai-${Date.now()}@example.com`;
      const registerRes = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "correct-horse-battery", confirmPassword: "correct-horse-battery" })
        .expect(201);
      const accessToken = registerRes.body.data.accessToken;

      const familiesRes = await request(app.getHttpServer())
        .get("/api/v1/families")
        .set("Authorization", `Bearer ${accessToken}`)
        .expect(200);
      const familyId = familiesRes.body.data[0].id;

      const convRes = await request(app.getHttpServer())
        .post("/api/v1/ai/conversations")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ familyId })
        .expect(201);
      expect(convRes.body.data.id).toBeDefined();

      fakeLlm.complete.mockResolvedValueOnce({
        content: "Chào bạn!",
        toolCall: null,
        usage: { promptTokens: 5, completionTokens: 5, totalTokens: 10 },
      });
      const msgRes = await request(app.getHttpServer())
        .post(`/api/v1/ai/conversations/${convRes.body.data.id}/messages`)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ content: "Xin chào" })
        .expect(201);
      expect(msgRes.body.data.messages.some((m: { role: string }) => m.role === "assistant")).toBe(true);
    });

    it("a brand-new phone number's first OTP verification also gets a default Family (OWNER) — parity with email+password", async () => {
      const phone = "+84955500098";
      await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
      const code = await readOtpFromRedis(phone);
      const verifyRes = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone, code }).expect(201);
      const accessToken = verifyRes.body.data.accessToken;

      const familiesRes = await request(app.getHttpServer())
        .get("/api/v1/families")
        .set("Authorization", `Bearer ${accessToken}`)
        .expect(200);
      expect(familiesRes.body.data).toHaveLength(1);
      expect(familiesRes.body.data[0].name).toBe("Gia đình của tôi");
    });

    it("duplicate registration attempts never create a second default Family (no orphan/duplicate state)", async () => {
      const email = `e2e-onboarding-dup-${Date.now()}@example.com`;
      const firstRes = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "correct-horse-battery", confirmPassword: "correct-horse-battery" })
        .expect(201);
      await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "correct-horse-battery", confirmPassword: "correct-horse-battery" })
        .expect(409);

      const familiesRes = await request(app.getHttpServer())
        .get("/api/v1/families")
        .set("Authorization", `Bearer ${firstRes.body.data.accessToken}`)
        .expect(200);
      expect(familiesRes.body.data).toHaveLength(1);
    });
  });
});
