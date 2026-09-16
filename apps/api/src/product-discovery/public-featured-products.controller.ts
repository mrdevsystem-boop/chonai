import { Controller, Get } from "@nestjs/common";
import { ProductDiscoveryService } from "./product-discovery.service";

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §A/§E2). `@Controller("home")`,
 * single route, NO guard at all — same "first-genuinely-unauthenticated-
 * read-endpoint" shape the (reverted) admin-ai-prompts feature's
 * `PublicAiPromptsController` already proved works in this codebase. Never
 * calls Accesstrade (NFR-3) — reads only from `DiscoveredProductCache` via
 * `CacheService.getOrSet`. Never 401s, never errors because of a vendor
 * outage — worst case is an empty/shorter array (UC-06/UC-08/UC-10).
 */
@Controller("home")
export class PublicFeaturedProductsController {
  constructor(private readonly service: ProductDiscoveryService) {}

  @Get("featured-products")
  list() {
    return this.service.listFeatured();
  }
}
