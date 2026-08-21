import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ProductMerchantPrice } from "../database/entities/product-merchant-price.entity";
import { MerchantPriceQuote, PriceIngestionPort } from "./price-ingestion.port";

/**
 * Non-production stub (Owner Decision 1/3, IMPLEMENTATION_PLAN.md §8):
 * "fetches" prices by reading whatever is already seeded in
 * `product_merchant_prices` — the latest observed row per merchant. No
 * network call, no scraper, no paid data provider. Clearly marked
 * non-production; swap this class for a real implementation behind
 * PriceIngestionPort when a data source is named and approved.
 */
@Injectable()
export class SeededPriceIngestionPort implements PriceIngestionPort {
  constructor(@InjectRepository(ProductMerchantPrice) private readonly prices: Repository<ProductMerchantPrice>) {}

  async fetchLatestPrices(productId: string): Promise<MerchantPriceQuote[]> {
    const rows = await this.prices
      .createQueryBuilder("pmp")
      .distinctOn(["pmp.merchantId"])
      .where("pmp.productId = :productId", { productId })
      .orderBy("pmp.merchantId", "ASC")
      .addOrderBy("pmp.observedAt", "DESC")
      .getMany();

    return rows.map((r) => ({
      merchantId: r.merchantId,
      price: r.price,
      productUrl: r.productUrl,
      observedAt: r.observedAt,
    }));
  }
}
