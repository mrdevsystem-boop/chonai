import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Slice 07 schema (IMPLEMENTATION_PLAN.md Slice 07 / CHONAI_API_DB_CONTRACT.md
 * §3, Owner Decisions 2/3/5): business_leads, business_solutions. Matches
 * the entities under src/database/entities/ exactly. Hand-authored (same
 * reason as Slice 01-06's migrations — see docs/DECISIONS.md). Preserves
 * all Slice 01-06 tables/data untouched — this migration only ever CREATEs
 * new objects. `company_size_range`/`budget_range` are plain `text`
 * columns, deliberately NOT a CHECK-constrained enum (Owner Decision 3 —
 * exact option values are not yet authoritative; do not promote
 * illustrative ranges into a DB-level enum).
 */
export class Slice07Schema1755400000000 implements MigrationInterface {
  name = "Slice07Schema1755400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "business_lead_status_enum" AS ENUM ('new', 'contacted', 'closed');
    `);
    await queryRunner.query(`
      CREATE TABLE "business_leads" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "full_name" text NOT NULL,
        "phone" text NOT NULL,
        "email" text NOT NULL,
        "company_name" text,
        "company_size_range" text,
        "budget_range" text,
        "needs" text NOT NULL,
        "consent_at" timestamptz NOT NULL,
        "request_code" text NOT NULL UNIQUE,
        "status" "business_lead_status_enum" NOT NULL DEFAULT 'new',
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_business_leads_user_id" ON "business_leads" ("user_id");`);
    await queryRunner.query(`CREATE INDEX "IDX_business_leads_status" ON "business_leads" ("status");`);

    await queryRunner.query(`
      CREATE TYPE "business_solution_category_enum" AS ENUM ('accounting', 'einvoice', 'digital_signature', 'hr', 'other');
    `);
    await queryRunner.query(`
      CREATE TABLE "business_solutions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" text NOT NULL,
        "vendor" text,
        "category" "business_solution_category_enum" NOT NULL,
        "price_from" numeric(14,2),
        "price_unit" text,
        "ai_fit_score" smallint CHECK ("ai_fit_score" IS NULL OR ("ai_fit_score" >= 0 AND "ai_fit_score" <= 100)),
        "trusted_by_count" int,
        "rating" numeric(2,1),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_business_solutions_category" ON "business_solutions" ("category");`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "business_solutions";`);
    await queryRunner.query(`DROP TYPE "business_solution_category_enum";`);
    await queryRunner.query(`DROP TABLE "business_leads";`);
    await queryRunner.query(`DROP TYPE "business_lead_status_enum";`);
  }
}
