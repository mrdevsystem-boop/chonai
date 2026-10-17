import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AppConfig } from "../config/configuration";
import { HotProduct } from "../database/entities/hot-product.entity";
import { AdminAuthGuard } from "../admin/guards/admin-auth.guard";
import { AdminHotProductsController } from "./admin-hot-products.controller";
import { PublicHotProductsController } from "./public-hot-products.controller";
import { HotProductsService } from "./hot-products.service";
import { HotProductRefreshScheduler } from "./hot-product-refresh.scheduler";
import { HotPublicRateLimitGuard } from "./hot-public-rate-limit.guard";
import { HotLinkState } from "./hot-link-state";
import { HOT_PRODUCT_SOURCE } from "./hot-product-source.port";
import { TikiHotProductSource } from "./sources/tiki-hot-product.source";

/**
 * Feature: hot-products (ARCHITECTURE.md). New standalone module — same
 * wiring as `ProductDiscoveryModule`: reuses `AdminAuthGuard` directly with
 * its own `JwtModule.registerAsync` (same secret) and no dependency on
 * `AdminModule`. `AuditService`/`CacheService` come from the global
 * Audit/Common modules. `HOT_PRODUCT_SOURCE` is the pluggable port; Tiki is
 * the only implementation now.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([HotProduct]),
    JwtModule.registerAsync({
      useFactory: (config: ConfigService<AppConfig, true>) => ({
        secret: config.get("auth", { infer: true }).jwtSecret,
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AdminHotProductsController, PublicHotProductsController],
  providers: [HotProductsService, HotPublicRateLimitGuard, HotProductRefreshScheduler, HotLinkState, AdminAuthGuard, TikiHotProductSource, { provide: HOT_PRODUCT_SOURCE, useExisting: TikiHotProductSource }],
})
export class HotProductsModule {}
