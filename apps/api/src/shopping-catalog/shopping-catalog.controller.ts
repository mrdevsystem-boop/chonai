import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { MutationRateLimitGuard } from "../common/guards/mutation-rate-limit.guard";
import { ShoppingCatalogService } from "./shopping-catalog.service";
import { CompareProductsDto } from "./dto/compare-products.dto";

/**
 * CHONAI_API_DB_CONTRACT.md §1 (SHOPPING) — the CHỌNAI Shopping pillar
 * (product catalog), not the Family Shopping List (`../shopping`). Shares
 * the `/shopping` prefix per the approved route contract, with distinct
 * `products/*` sub-paths — no route collision with the Family module.
 */
@Controller("shopping")
@UseGuards(JwtAuthGuard, MutationRateLimitGuard)
export class ShoppingCatalogController {
  constructor(private readonly catalog: ShoppingCatalogService) {}

  @Get("products")
  search(
    @Query("q") q?: string,
    @Query("category") category?: string,
    @Query("minPrice") minPrice?: string,
    @Query("maxPrice") maxPrice?: string,
    @Query("brand") brand?: string,
    @Query("sort") sort?: "newest" | "deal_score",
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string
  ) {
    return this.catalog.search({
      q,
      category,
      brand,
      sort,
      minPrice: minPrice !== undefined ? Number(minPrice) : undefined,
      maxPrice: maxPrice !== undefined ? Number(maxPrice) : undefined,
      page: page !== undefined ? Number(page) : undefined,
      pageSize: pageSize !== undefined ? Number(pageSize) : undefined,
    });
  }

  @Get("products/:id")
  getById(@Param("id") id: string) {
    return this.catalog.getById(id);
  }

  @Get("products/:id/merchant-prices")
  getMerchantPrices(@Param("id") id: string) {
    return this.catalog.getMerchantPrices(id);
  }

  @Post("products/compare")
  compare(@Body() dto: CompareProductsDto) {
    return this.catalog.compare(dto.productIds);
  }
}
