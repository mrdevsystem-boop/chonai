import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Slice 08 schema (IMPLEMENTATION_PLAN.md Slice 08 / CHONAI_API_DB_CONTRACT.md
 * §4, Owner Decisions 1/3/5/6): user_preferences, ai_memory_entries only.
 * Hand-authored (same reason as Slice 01-07's migrations — see
 * docs/DECISIONS.md). Additive-only — preserves all Slice 01-07
 * tables/data untouched.
 *
 * `connected_retailer_accounts` is deliberately NOT created here (Owner
 * Decision 6 — completely out of scope; no OAuth/integration spec exists
 * for any named retailer).
 */
export class Slice08Schema1755500000000 implements MigrationInterface {
  name = "Slice08Schema1755500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user_preferences" (
        "user_id" uuid PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
        "interests" text[] NOT NULL DEFAULT '{}',
        "budget_range" text,
        "preferred_channels" text[] NOT NULL DEFAULT '{}',
        "purchase_time_of_day" text,
        "product_priority" text,
        "compares_price_before_buying" boolean,
        "tracks_price_before_buying" boolean,
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "ai_memory_category_enum" AS ENUM ('shopping', 'family', 'business', 'preferences');
    `);
    await queryRunner.query(`
      CREATE TABLE "ai_memory_entries" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "category" "ai_memory_category_enum" NOT NULL,
        "summary" text NOT NULL,
        "item_ref" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_ai_memory_entries_user_id" ON "ai_memory_entries" ("user_id");`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "ai_memory_entries";`);
    await queryRunner.query(`DROP TYPE "ai_memory_category_enum";`);
    await queryRunner.query(`DROP TABLE "user_preferences";`);
  }
}
