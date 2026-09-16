import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §B3). Purely additive — two
 * brand-new tables, zero existing table/column/enum touched. Next free
 * timestamp slot after 1755700000000-AcceptInvitationSchema.ts (the
 * reverted admin-ai-prompts feature's own proposed use of this exact slot
 * never applied, since that feature's code was reverted before Backend ran).
 *
 * Amended in place (this pass, not a second migration — ARCHITECTURE.md's
 * revision note/§B3): vendor changed Shopee -> Accesstrade Pub2.
 * `campaign varchar(100) NOT NULL` added to `ai_search_keywords` (Accesstrade
 * has no server-side free-text search — a keyword is meaningless without a
 * target campaign to scan). `discovered_product_cache.external_id` widened
 * 120 -> 160 to comfortably fit the new composite "<product_id>::<campaign>"
 * shape. This file had never been committed/shipped when amended (confirmed
 * via `git status --short` / `git log --all`), so it was reverted against the
 * local dev DB and re-run rather than superseded by a second migration.
 */
export class ProductDiscoverySchema1755800000000 implements MigrationInterface {
  name = "ProductDiscoverySchema1755800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "ai_search_keywords" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "text" varchar(100) NOT NULL,
        "campaign" varchar(100) NOT NULL,
        "display_order" int NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_by_admin_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
        "last_resolved_at" timestamptz NULL,
        "last_resolved_product_count" int NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_ai_search_keywords_active_order"
      ON "ai_search_keywords" ("is_active", "display_order", "created_at");
    `);
    await queryRunner.query(`
      CREATE TABLE "discovered_product_cache" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "keyword_id" uuid NOT NULL REFERENCES "ai_search_keywords"("id") ON DELETE CASCADE,
        "position" int NOT NULL,
        "external_id" varchar(160) NOT NULL,
        "name" varchar(300) NOT NULL,
        "image_url" text NOT NULL,
        "price" numeric(14,2) NOT NULL,
        "currency" varchar(8) NOT NULL DEFAULT 'VND',
        "affiliate_url" text NOT NULL,
        "fetched_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_discovered_product_cache_keyword_position"
      ON "discovered_product_cache" ("keyword_id", "position");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "discovered_product_cache";`);
    await queryRunner.query(`DROP TABLE "ai_search_keywords";`);
  }
}
