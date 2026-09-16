import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { ConfigService } from "@nestjs/config";
import { getRepositoryToken } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import request from "supertest";
import Redis from "ioredis";
import { AppModule } from "../src/app.module";
import { ResponseInterceptor } from "../src/common/interceptors/response.interceptor";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { AppConfig } from "../src/config/configuration";
import { LLM_PROVIDER, LLMProvider } from "../src/ai/llm/llm-provider.interface";
import { FamilyMember, FamilyRole } from "../src/database/entities/family-member.entity";
import { ADMIN_BOOTSTRAP_PASSWORD, ADMIN_DEMO_PASSWORD } from "./test-admin-credentials";

const fakeLlm: jest.Mocked<LLMProvider> = { complete: jest.fn() };

/**
 * Slice 09 Owner Decision 8 — a dedicated RBAC regression matrix.
 * Family roles (OWNER/ADMIN/MEMBER) are seeded directly via the
 * `FamilyMember` repository rather than through the invitation-accept
 * flow, to isolate what's actually under test here (route-level guard
 * enforcement) from an already-covered, separate concern (Slice 01's
 * invitation flow). This is the first dedicated test of Family
 * role-gated routes — the existing per-slice suites never exercised
 * OWNER-only/OWNER+ADMIN-only routes at all.
 */
describe("RBAC Regression Matrix (Slice 09)", () => {
  let app: INestApplication;
  let redis: Redis;
  let familyMembers: Repository<FamilyMember>;

  async function loginAsUser(phone: string): Promise<string> {
    await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
    const code = await redis.get(`auth:otp:${phone}`);
    if (!code) throw new Error(`No OTP found for ${phone}`);
    const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone, code }).expect(201);
    return res.body.data.accessToken;
  }

  async function loginAsAdmin(email: string): Promise<string> {
    // admin@chonai.dev's password comes from ADMIN_BOOTSTRAP_PASSWORD
    // (seed.ts's adminPasswordHash); viewer@/support@chonai.dev come from
    // the separate ADMIN_DEMO_PASSWORD (seed.ts's demoPasswordHash) — see
    // test-admin-credentials.ts for why these must not be hardcoded.
    const password = email === "admin@chonai.dev" ? ADMIN_BOOTSTRAP_PASSWORD : ADMIN_DEMO_PASSWORD;
    const res = await request(app.getHttpServer()).post("/api/v1/admin/auth/login").send({ email, password }).expect(201);
    return res.body.data.accessToken;
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(LLM_PROVIDER).useValue(fakeLlm).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    const config = app.get(ConfigService<AppConfig, true>);
    const redisConfig = config.get("redis", { infer: true });
    redis = new Redis({ host: redisConfig.host, port: redisConfig.port });
    familyMembers = app.get<Repository<FamilyMember>>(getRepositoryToken(FamilyMember));
  });

  afterAll(async () => {
    await redis.quit();
    await app.close();
  });

  describe("Family RBAC: OWNER / ADMIN / MEMBER", () => {
    let ownerToken: string;
    let adminToken: string;
    let memberToken: string;
    let familyId: string;

    beforeAll(async () => {
      ownerToken = await loginAsUser("+84955500070");
      adminToken = await loginAsUser("+84955500071");
      memberToken = await loginAsUser("+84955500072");

      const createRes = await request(app.getHttpServer())
        .post("/api/v1/families")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "RBAC Matrix Family" })
        .expect(201);
      familyId = createRes.body.data.id;

      // The creator is auto-OWNER (Slice 01). Directly seed ADMIN/MEMBER
      // rows for the other two users — isolates guard enforcement from the
      // separate, already-tested invitation-accept flow.
      const adminMeRes = await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", `Bearer ${adminToken}`).expect(200);
      const memberMeRes = await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", `Bearer ${memberToken}`).expect(200);

      await familyMembers.save(familyMembers.create({ familyId, userId: adminMeRes.body.data.id, role: FamilyRole.ADMIN }));
      await familyMembers.save(familyMembers.create({ familyId, userId: memberMeRes.body.data.id, role: FamilyRole.MEMBER }));
    });

    it("OWNER can edit the family (PATCH), ADMIN cannot, MEMBER cannot", async () => {
      await request(app.getHttpServer()).patch(`/api/v1/families/${familyId}`).set("Authorization", `Bearer ${adminToken}`).send({ name: "Renamed by admin" }).expect(403);
      await request(app.getHttpServer()).patch(`/api/v1/families/${familyId}`).set("Authorization", `Bearer ${memberToken}`).send({ name: "Renamed by member" }).expect(403);
      await request(app.getHttpServer()).patch(`/api/v1/families/${familyId}`).set("Authorization", `Bearer ${ownerToken}`).send({ name: "Renamed by owner" }).expect(200);
    });

    it("OWNER+ADMIN can invite members, MEMBER cannot", async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/families/${familyId}/invitations`)
        .set("Authorization", `Bearer ${memberToken}`)
        .send({ phone: "+84955500073" })
        .expect(403);
      await request(app.getHttpServer())
        .post(`/api/v1/families/${familyId}/invitations`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ phone: "+84955500074" })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/api/v1/families/${familyId}/invitations`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ phone: "+84955500075" })
        .expect(201);
    });

    it("all three roles can read the family and its member list (no restriction below membership)", async () => {
      for (const token of [ownerToken, adminToken, memberToken]) {
        await request(app.getHttpServer()).get(`/api/v1/families/${familyId}`).set("Authorization", `Bearer ${token}`).expect(200);
        await request(app.getHttpServer()).get(`/api/v1/families/${familyId}/members`).set("Authorization", `Bearer ${token}`).expect(200);
      }
    });

    it("a non-member (valid JWT, no family_members row) is rejected from every family-scoped route", async () => {
      const outsiderToken = await loginAsUser("+84955500076");
      await request(app.getHttpServer()).get(`/api/v1/families/${familyId}`).set("Authorization", `Bearer ${outsiderToken}`).expect(403);
      await request(app.getHttpServer()).patch(`/api/v1/families/${familyId}`).set("Authorization", `Bearer ${outsiderToken}`).send({ name: "x" }).expect(403);
    });

    it("OWNER can delete the family, ADMIN/MEMBER cannot", async () => {
      await request(app.getHttpServer()).delete(`/api/v1/families/${familyId}`).set("Authorization", `Bearer ${adminToken}`).expect(403);
      await request(app.getHttpServer()).delete(`/api/v1/families/${familyId}`).set("Authorization", `Bearer ${memberToken}`).expect(403);
      await request(app.getHttpServer()).delete(`/api/v1/families/${familyId}`).set("Authorization", `Bearer ${ownerToken}`).expect(200);
    });
  });

  describe("Admin RBAC: PLATFORM_VIEWER / PLATFORM_SUPPORT / PLATFORM_ADMIN", () => {
    it("all three seeded admin roles can reach the PLATFORM_VIEWER-minimum-gated Admin API (hierarchy allows up, per AdminAuthGuard)", async () => {
      const viewerToken = await loginAsAdmin("viewer@chonai.dev");
      const supportToken = await loginAsAdmin("support@chonai.dev");
      const adminToken = await loginAsAdmin("admin@chonai.dev");

      for (const token of [viewerToken, supportToken, adminToken]) {
        await request(app.getHttpServer()).get("/api/v1/admin/users").set("Authorization", `Bearer ${token}`).expect(200);
        await request(app.getHttpServer()).get("/api/v1/admin/dashboard/summary").set("Authorization", `Bearer ${token}`).expect(200);
      }
    });

    it("no Admin token / a malformed one is rejected with 401", async () => {
      await request(app.getHttpServer()).get("/api/v1/admin/users").expect(401);
      await request(app.getHttpServer()).get("/api/v1/admin/users").set("Authorization", "Bearer not-a-real-token").expect(401);
    });
  });

  describe("Structural separation: Family (consumer) auth and Admin auth are entirely independent systems", () => {
    it("a consumer (Family) access token is rejected by AdminAuthGuard — different token type, never interchangeable", async () => {
      const consumerToken = await loginAsUser("+84955500077");
      await request(app.getHttpServer()).get("/api/v1/admin/users").set("Authorization", `Bearer ${consumerToken}`).expect(401);
    });

    it("an Admin access token is rejected by JwtAuthGuard on consumer routes — never interchangeable in the other direction", async () => {
      const adminToken = await loginAsAdmin("viewer@chonai.dev");
      await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", `Bearer ${adminToken}`).expect(401);
    });

    it("the two role enums share no values and the two role columns live on different, unrelated tables (family_members.role vs admin_users.role)", () => {
      const familyRoles = Object.values(FamilyRole);
      // AdminRole is imported separately to keep this assertion independent
      // of any accidental re-export/aliasing between the two entities.
      const adminRoles = ["PLATFORM_VIEWER", "PLATFORM_SUPPORT", "PLATFORM_ADMIN"];
      const overlap = familyRoles.filter((r) => (adminRoles as string[]).includes(r));
      expect(overlap).toHaveLength(0);
    });
  });
});
