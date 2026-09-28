import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Feature: trending-keywords (docs/features/trending-keywords/ARCHITECTURE.md
 * Decisions 1-2). Purely additive — two brand-new tables, zero existing
 * table/column/enum touched. Next free timestamp slot after
 * 1755800000000-ProductDiscoverySchema.ts.
 */
export class TrendingKeywordsSchema1755900000000 implements MigrationInterface {
  name = "TrendingKeywordsSchema1755900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "product_search_queries" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "query_text" varchar(200) NOT NULL,
        "query_normalized" varchar(200) NOT NULL,
        "user_id" uuid NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_product_search_queries_normalized_created"
      ON "product_search_queries" ("query_normalized", "created_at");
    `);

    await queryRunner.query(`
      CREATE TYPE "trending_keyword_candidate_status_enum" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
      CREATE TABLE "trending_keyword_candidates" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "text" varchar(100) NOT NULL,
        "normalized_text" varchar(100) NOT NULL,
        "search_count" int NOT NULL,
        "status" "trending_keyword_candidate_status_enum" NOT NULL DEFAULT 'PENDING',
        "first_seen_at" timestamptz NOT NULL,
        "last_computed_at" timestamptz NOT NULL,
        "decided_by_admin_id" uuid NULL REFERENCES "admin_users"("id") ON DELETE SET NULL,
        "decided_at" timestamptz NULL,
        "created_ai_search_keyword_id" uuid NULL REFERENCES "ai_search_keywords"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_trending_keyword_candidates_normalized_text" UNIQUE ("normalized_text")
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_trending_keyword_candidates_status"
      ON "trending_keyword_candidates" ("status");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "trending_keyword_candidates";`);
    await queryRunner.query(`DROP TYPE "trending_keyword_candidate_status_enum";`);
    await queryRunner.query(`DROP TABLE "product_search_queries";`);
  }
}
