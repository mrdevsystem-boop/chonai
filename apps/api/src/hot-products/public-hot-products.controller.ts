import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { HotPublicRateLimitGuard } from "./hot-public-rate-limit.guard";
import { HotProductsService } from "./hot-products.service";
import { HotProductListQueryDto } from "./dto/hot-product-list-query.dto";

/**
 * Feature: hot-products (ARCHITECTURE.md "Public API"). `@Controller("hot")`,
 * NO guard at all — same genuinely-unauthenticated shape as
 * `PublicFeaturedProductsController` (there is no global auth guard in this
 * app; every controller opts in with `@UseGuards`). Public showcase, no PII,
 * reads only from Postgres(+Redis cache) — NEVER calls Tiki per request.
 *
 * Rate limiting: per-IP via `HotPublicRateLimitGuard` (Redis, fails open).
 */
@Controller("hot")
@UseGuards(HotPublicRateLimitGuard)
export class PublicHotProductsController {
  constructor(private readonly service: HotProductsService) {}

  @Get("categories")
  categories() {
    return this.service.listCategories();
  }

  @Get("products")
  products(@Query() query: HotProductListQueryDto) {
    return this.service.listProducts(query);
  }
}
