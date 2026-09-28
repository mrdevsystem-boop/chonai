import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BullModule } from "@nestjs/bullmq";
import { AppConfig } from "../config/configuration";
import { AiSearchKeyword } from "../database/entities/ai-search-keyword.entity";
import { DiscoveredProductCache } from "../database/entities/discovered-product-cache.entity";
import { ProductSearchQuery } from "../database/entities/product-search-query.entity";
import { TrendingKeywordCandidate } from "../database/entities/trending-keyword-candidate.entity";
import { AdminAuthGuard } from "../admin/guards/admin-auth.guard";
import { AdminProductKeywordsController } from "./admin-product-keywords.controller";
import { PublicFeaturedProductsController } from "./public-featured-products.controller";
import { ProductDiscoveryService } from "./product-discovery.service";
import { PRODUCT_DISCOVERY_PORT } from "./product-discovery.port";
import { AccesstradeProvider } from "./providers/accesstrade.provider";
import { PRODUCT_KEYWORD_REFRESH_QUEUE } from "./queue/product-keyword-refresh.constants";
import { ProductKeywordRefreshScheduler } from "./queue/product-keyword-refresh.scheduler";
import { ProductKeywordRefreshProcessor } from "./queue/product-keyword-refresh.processor";
import { TrendingKeywordAggregationScheduler } from "./queue/trending-keyword-aggregation.scheduler";

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §A). New standalone module —
 * not merged into `AdminModule`/`DealRadarModule`/`ShoppingCatalogModule`.
 * Zero lines change in any of those modules' own files — only `app.module.ts`
 * gains one import.
 *
 * `AdminAuthGuard` is reused directly (not re-implemented) but this module
 * declares NO dependency on `AdminModule` itself — mirrors exactly how the
 * (reverted) admin-ai-prompts feature's own SA doc designed the identical
 * reuse: `AdminAuthGuard` only needs `JwtService` (+ the globally-available
 * `Reflector`), so this module brings its own `JwtModule.registerAsync` (same
 * secret, via `ConfigService`) and registers `AdminAuthGuard` as its own
 * provider so Nest's DI container can instantiate it for
 * `AdminProductKeywordsController`'s `@UseGuards(AdminAuthGuard)`.
 *
 * `PRODUCT_DISCOVERY_PORT` is selected via a `useFactory` provider reading
 * `PRODUCT_DISCOVERY_DRIVER` (default "accesstrade") — mirrors `StorageModule`'s
 * `useFactory`-over-`useClass` pattern. Only "accesstrade" has a real
 * implementation this round; an unrecognized driver string throws at boot
 * (a genuine misconfiguration/typo) — this is orthogonal to whether
 * Accesstrade *credentials* exist, which `AccesstradeProvider.isConfigured()`
 * alone decides at call time (USE_CASES.md §1.2).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([AiSearchKeyword, DiscoveredProductCache, ProductSearchQuery, TrendingKeywordCandidate]),
    BullModule.registerQueue({ name: PRODUCT_KEYWORD_REFRESH_QUEUE }),
    JwtModule.registerAsync({
      useFactory: (config: ConfigService<AppConfig, true>) => ({
        secret: config.get("auth", { infer: true }).jwtSecret,
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AdminProductKeywordsController, PublicFeaturedProductsController],
  providers: [
    ProductDiscoveryService,
    AdminAuthGuard,
    ProductKeywordRefreshScheduler,
    ProductKeywordRefreshProcessor,
    TrendingKeywordAggregationScheduler,
    {
      provide: PRODUCT_DISCOVERY_PORT,
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const { driver } = config.get("productDiscovery", { infer: true });
        if (driver === "accesstrade") return new AccesstradeProvider(config);
        throw new Error(`Unsupported PRODUCT_DISCOVERY_DRIVER "${driver}" — only "accesstrade" is implemented this round`);
      },
      inject: [ConfigService],
    },
  ],
  // Feature: ai-product-search (ARCHITECTURE.md Decision 1/3) — AiModule
  // injects ProductDiscoveryService for `search_products` / `GET
  // /ai/products/for-you`, same cross-module dependency shape as
  // AiModule -> ShoppingCatalogModule/BusinessModule.
  exports: [ProductDiscoveryService],
})
export class ProductDiscoveryModule {}
