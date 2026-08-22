import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { ConfigService } from "@nestjs/config";
import { getDataSourceToken } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import request from "supertest";
import Redis from "ioredis";
import { AppModule } from "../src/app.module";
import { ResponseInterceptor } from "../src/common/interceptors/response.interceptor";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { AppConfig } from "../src/config/configuration";
import { LLM_PROVIDER, LLMProvider } from "../src/ai/llm/llm-provider.interface";
import { LEAD_ROUTING_PORT } from "../src/business/lead-routing.port";
import { StubLeadRoutingProvider } from "../src/business/stub-lead-routing.provider";
import { PRICE_INGESTION_PORT } from "../src/shopping-catalog/price-ingestion.port";
import { SeededPriceIngestionPort } from "../src/shopping-catalog/seeded-price-ingestion.provider";

const fakeLlm: jest.Mocked<LLMProvider> = { complete: jest.fn() };

/**
 * Slice 09 Owner Decision 5 — a DEDICATED contract-regression suite,
 * independent of the per-slice tests already covering related behavior
 * (`app.e2e-spec.ts`'s Slice 06/07 blocks). Purpose: prove that every
 * PARTIALLY READY external boundary named in `IMPLEMENTATION_PLAN.md`
 * §22/§32 is still stubbed, not silently promoted to "real" by an
 * unnoticed dependency bump or refactor. Every check here runs at two
 * levels where possible: (a) DI-level — the actual bound provider class,
 * not just its observable behavior; (b) behavioral — a live HTTP call
 * plus a `global.fetch` spy proving no outbound network call occurs.
 */
describe("Contract Regression — PARTIALLY READY boundaries remain stubbed (Slice 09)", () => {
  let app: INestApplication;
  let moduleFixture: TestingModule;
  let redis: Redis;
  let ownerToken: string;

  async function loginAsOwner(phone: string): Promise<string> {
    await request(app.getHttpServer()).post("/api/v1/auth/request-otp").send({ phone }).expect(201);
    const code = await redis.get(`auth:otp:${phone}`);
    if (!code) throw new Error(`No OTP found in Redis for ${phone}`);
    const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-otp").send({ phone, code }).expect(201);
    return res.body.data.accessToken;
  }

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(LLM_PROVIDER).useValue(fakeLlm).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    const config = app.get(ConfigService<AppConfig, true>);
    const redisConfig = config.get("redis", { infer: true });
    redis = new Redis({ host: redisConfig.host, port: redisConfig.port });

    ownerToken = await loginAsOwner("+84955500060");
  });

  afterAll(async () => {
    await redis.quit();
    await app.close();
  });

  describe("Business — LeadRoutingPort", () => {
    it("DI-level: the bound provider is StubLeadRoutingProvider, not some other implementation", () => {
      const bound = moduleFixture.get(LEAD_ROUTING_PORT);
      expect(bound).toBeInstanceOf(StubLeadRoutingProvider);
    });

    it("behavioral: creating a real lead never makes an outbound network call", async () => {
      const fetchSpy = jest.spyOn(global, "fetch" as never).mockImplementation(() => {
        throw new Error("LeadRoutingPort stub must never make a network call — contract regression failure");
      });

      await request(app.getHttpServer())
        .post("/api/v1/business/leads")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ fullName: "Contract Regression Test", phone: "+84900000097", email: "contract@example.com", needs: ["accounting"], consent: true })
        .expect(201);

      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });
  });

  describe("Shopping / Deal Radar — PriceIngestionPort", () => {
    it("DI-level: the bound provider is SeededPriceIngestionPort, not some other implementation", () => {
      const bound = moduleFixture.get(PRICE_INGESTION_PORT);
      expect(bound).toBeInstanceOf(SeededPriceIngestionPort);
    });

    it("behavioral: reading merchant prices for a real seeded product never makes an outbound network call", async () => {
      const listRes = await request(app.getHttpServer()).get("/api/v1/shopping/products").set("Authorization", `Bearer ${ownerToken}`).expect(200);
      const productId = listRes.body.data.items[0]?.id;
      expect(productId).toBeDefined();

      const fetchSpy = jest.spyOn(global, "fetch" as never).mockImplementation(() => {
        throw new Error("PriceIngestionPort stub must never make a network call — contract regression failure");
      });

      await request(app.getHttpServer()).get(`/api/v1/shopping/products/${productId}/merchant-prices`).set("Authorization", `Bearer ${ownerToken}`).expect(200);

      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });
  });

  describe("Deal Radar — subscription/upgrade remains blocked", () => {
    it("POST /deal-radar/subscription/upgrade still returns 501 NOT_IMPLEMENTED, never a real billing flow", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/deal-radar/subscription/upgrade")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(501);
      expect(res.body.error.code).toBe("NOT_IMPLEMENTED");
    });
  });

  describe("AI Memory — connected-accounts sub-feature remains entirely unbuilt", () => {
    it("GET /ai-memory/connected-accounts does not exist (404, not a live control)", async () => {
      await request(app.getHttpServer()).get("/api/v1/ai-memory/connected-accounts").set("Authorization", `Bearer ${ownerToken}`).expect(404);
    });

    it("POST /ai-memory/connected-accounts does not exist (404, not a live control)", async () => {
      await request(app.getHttpServer()).post("/api/v1/ai-memory/connected-accounts").set("Authorization", `Bearer ${ownerToken}`).send({}).expect(404);
    });

    it("DELETE /ai-memory/connected-accounts does not exist as a distinct route — it only matches the generic DELETE /ai-memory/:id wildcard, which correctly rejects it as an invalid (non-UUID) identifier rather than treating it as a live control", async () => {
      const res = await request(app.getHttpServer()).delete("/api/v1/ai-memory/connected-accounts").set("Authorization", `Bearer ${ownerToken}`).expect(400);
      expect(res.body.error.code).toBe("BAD_REQUEST");
    });

    it("the connected_retailer_accounts table does not exist anywhere in the schema (Owner Decision 6, Slice 08 & Slice 09)", async () => {
      const dataSource = app.get<DataSource>(getDataSourceToken());
      const rows = await dataSource.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'connected_retailer_accounts'"
      );
      expect(rows).toHaveLength(0);
    });
  });
});
