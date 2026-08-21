import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { Product } from "../database/entities/product.entity";
import { Merchant } from "../database/entities/merchant.entity";
import { CacheService } from "../common/cache.service";
import { PRICE_INGESTION_PORT, PriceIngestionPort } from "./price-ingestion.port";

export interface SearchProductsQuery {
  q?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  brand?: string;
  /** Only fields that exist directly on Product — no price-aggregation sort is implemented (see SLICE_06_IMPLEMENTATION_REPORT.md). */
  sort?: "newest" | "deal_score";
  page?: number;
  pageSize?: number;
}

export interface MerchantPriceRow {
  merchant: { id: string; name: string; logoUrl: string | null };
  price: string;
  url: string | null;
  observedAt: Date;
}

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

/**
 * CHONAI_API_DB_CONTRACT.md §1 (SHOPPING) — approved CRUD/read surface,
 * seeded/mock data only (Owner Decision 1). Distinct from the existing
 * Family Shopping List module (`../shopping`) — this is the CHỌNAI Shopping
 * pillar (product catalog), not the Family module's shopping_lists/items.
 *
 * `minPrice`/`maxPrice` filter on the current merchant-price rows, but
 * since a product's identity here is price-agnostic (price lives on
 * `product_merchant_prices`, one row per merchant), the filter matches any
 * product that has at least one merchant price within range — a
 * documented technical default, not specified further in any canonical
 * document.
 */
@Injectable()
export class ShoppingCatalogService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Merchant) private readonly merchants: Repository<Merchant>,
    @Inject(PRICE_INGESTION_PORT) private readonly priceIngestion: PriceIngestionPort,
    private readonly cache: CacheService
  ) {}

  private searchKey(query: SearchProductsQuery): string {
    return `shopping:search:${JSON.stringify(query)}`;
  }
  private detailKey(id: string): string {
    return `shopping:product:${id}`;
  }
  private pricesKey(id: string): string {
    return `shopping:merchant-prices:${id}`;
  }

  async search(query: SearchProductsQuery): Promise<{ items: Product[]; total: number; page: number }> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE));

    return this.cache.getOrSet(this.searchKey({ ...query, page, pageSize }), async () => {
      const qb = this.products.createQueryBuilder("product");
      if (query.q) qb.andWhere("product.name ILIKE :q", { q: `%${query.q}%` });
      if (query.category) qb.andWhere("product.category = :category", { category: query.category });
      if (query.brand) qb.andWhere("product.brand = :brand", { brand: query.brand });
      if (query.minPrice !== undefined || query.maxPrice !== undefined) {
        qb.andWhere((sub) => {
          const sq = sub
            .subQuery()
            .select("1")
            .from("product_merchant_prices", "pmp")
            .where("pmp.product_id = product.id");
          if (query.minPrice !== undefined) sq.andWhere("pmp.price >= :minPrice", { minPrice: query.minPrice });
          if (query.maxPrice !== undefined) sq.andWhere("pmp.price <= :maxPrice", { maxPrice: query.maxPrice });
          return `EXISTS ${sq.getQuery()}`;
        });
      }
      if (query.sort === "deal_score") qb.orderBy("product.dealScore", "DESC", "NULLS LAST");
      else qb.orderBy("product.createdAt", "DESC");

      const [items, total] = await qb
        .skip((page - 1) * pageSize)
        .take(pageSize)
        .getManyAndCount();
      return { items, total, page };
    });
  }

  async getById(id: string): Promise<Product> {
    return this.cache.getOrSet(this.detailKey(id), async () => {
      const product = await this.products.findOne({ where: { id } });
      if (!product) throw new NotFoundException("Product not found");
      return product;
    });
  }

  async getMerchantPrices(id: string): Promise<{ items: MerchantPriceRow[] }> {
    await this.getById(id); // 404 if the product itself doesn't exist
    return this.cache.getOrSet(this.pricesKey(id), async () => {
      const quotes = await this.priceIngestion.fetchLatestPrices(id);
      const merchantIds = quotes.map((q) => q.merchantId);
      const merchants = merchantIds.length ? await this.merchants.find({ where: { id: In(merchantIds) } }) : [];
      const byId = new Map(merchants.map((m) => [m.id, m]));
      return {
        items: quotes.map((q) => ({
          merchant: { id: q.merchantId, name: byId.get(q.merchantId)?.name ?? "Unknown", logoUrl: byId.get(q.merchantId)?.logoUrl ?? null },
          price: q.price,
          url: q.productUrl,
          observedAt: q.observedAt,
        })),
      };
    });
  }

  async compare(productIds: string[]): Promise<{ items: Product[] }> {
    const items = await this.products.find({ where: { id: In(productIds) } });
    if (items.length !== productIds.length) throw new NotFoundException("One or more products not found");
    if (items.length < 2) throw new BadRequestException("At least 2 products are required to compare");
    return { items };
  }
}
