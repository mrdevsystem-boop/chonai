import { Controller, Get, Query } from "@nestjs/common";
import { HotProductsService } from "./hot-products.service";
import { HotProductListQueryDto } from "./dto/hot-product-list-query.dto";

/**
 * Feature: hot-products (ARCHITECTURE.md "Public API"). `@Controller("hot")`,
 * NO guard at all — same genuinely-unauthenticated shape as
 * `PublicFeaturedProductsController` (there is no global auth guard in this
 * app; every controller opts in with `@UseGuards`). Public showcase, no PII,
 * reads only from Postgres(+Redis cache) — NEVER calls Tiki per request.
 *
 * Rate limiting: no public/IP-keyed limiter exists in `common/` (the
 * existing `MutationRateLimitGuard` is per authenticated user and no-ops on
 * GET), so none is applied here. Left as an OPEN ITEM rather than inventing
 * one (per ARCHITECTURE.md); the short Redis cache bounds DB load.
 */
@Controller("hot")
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
