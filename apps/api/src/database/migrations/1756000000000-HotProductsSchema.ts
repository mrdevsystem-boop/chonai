import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Feature: hot-products (docs/features/hot-products/ARCHITECTURE.md).
 * Purely additive — one brand-new table, zero existing table/column/enum
 * touched. Next free timestamp slot after 1755900000000-TrendingKeywordsSchema.ts.
 */
export class HotProductsSchema1756000000000 implements MigrationInterface {
  name = "HotProductsSchema1756000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "hot_products" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "source" varchar(20) NOT NULL,
        "external_id" varchar(160) NOT NULL,
        "category_slug" varchar(40) NOT NULL,
        "name" varchar(300) NOT NULL,
        "brand" varchar(120) NULL,
        "image_url" text NOT NULL,
        "price" numeric(14,2) NOT NULL,
        "list_price" numeric(14,2) NULL,
        "discount_percent" int NULL,
        "rating" numeric(3,2) NULL,
        "review_count" int NOT NULL DEFAULT 0,
        "sold_count" int NULL,
        "seller_name" varchar(160) NULL,
        "product_url" text NOT NULL,
        "affiliate_url_override" text NULL,
        "is_hidden" boolean NOT NULL DEFAULT false,
        "is_pinned" boolean NOT NULL DEFAULT false,
        "rank" int NOT NULL,
        "last_seen_at" timestamptz NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_hot_products_source_external_category" UNIQUE ("source", "external_id", "category_slug")
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_hot_products_category_hidden_rank"
      ON "hot_products" ("category_slug", "is_hidden", "rank");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "hot_products";`);
  }
}
