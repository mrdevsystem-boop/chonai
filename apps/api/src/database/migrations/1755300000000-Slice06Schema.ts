import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Slice 06 schema (IMPLEMENTATION_PLAN.md Slice 06 / CHONAI_API_DB_CONTRACT.md
 * §1-2, Owner Decision 2): products, merchants, product_merchant_prices,
 * price_history_points, deal_watchlist_items, price_alerts,
 * user_subscriptions. Matches the entities under src/database/entities/
 * exactly. Hand-authored (same reason as Slice 01-04's migrations — see
 * docs/DECISIONS.md). Preserves all Slice 01-05 tables/data untouched —
 * this migration only ever CREATEs new objects. Does NOT create
 * `product_offers` (Owner Decision 2 — that legacy name is not used).
 */
export class Slice06Schema1755300000000 implements MigrationInterface {
  name = "Slice06Schema1755300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Extends the Slice 01 notification_type_enum for Deal Radar's
    // price-check job. Additive only, not used within this same migration
    // transaction — safe under Postgres's "ALTER TYPE ... ADD VALUE"
    // same-transaction restriction (same pattern as Slice 02).
    await queryRunner.query(`ALTER TYPE "notification_type_enum" ADD VALUE 'PRICE_ALERT_TRIGGERED';`);

    await queryRunner.query(`
      CREATE TABLE "products" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(200) NOT NULL,
        "brand" varchar(120),
        "category" varchar(80),
        "image_url" text,
        "ai_score" smallint CHECK ("ai_score" IS NULL OR ("ai_score" >= 0 AND "ai_score" <= 100)),
        "deal_score" smallint CHECK ("deal_score" IS NULL OR ("deal_score" >= 0 AND "deal_score" <= 100)),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_products_category" ON "products" ("category");`);
    await queryRunner.query(`CREATE INDEX "IDX_products_deal_score" ON "products" ("deal_score");`);
    await queryRunner.query(`CREATE INDEX "IDX_products_ai_score" ON "products" ("ai_score");`);

    await queryRunner.query(`
      CREATE TABLE "merchants" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(120) NOT NULL,
        "logo_url" text,
        "affiliate_ref" text,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "product_merchant_prices" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
        "merchant_id" uuid NOT NULL REFERENCES "merchants"("id") ON DELETE CASCADE,
        "price" numeric(14,2) NOT NULL,
        "product_url" text,
        "observed_at" timestamptz NOT NULL
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_product_merchant_prices_product_id" ON "product_merchant_prices" ("product_id");`);

    await queryRunner.query(`
      CREATE TABLE "price_history_points" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
        "merchant_id" uuid REFERENCES "merchants"("id") ON DELETE SET NULL,
        "price" numeric(14,2) NOT NULL,
        "observed_at" timestamptz NOT NULL
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_price_history_points_product_observed" ON "price_history_points" ("product_id", "observed_at");`);

    await queryRunner.query(`
      CREATE TYPE "deal_watchlist_status_enum" AS ENUM ('watching', 'target_reached', 'stopped');
    `);
    await queryRunner.query(`
      CREATE TABLE "deal_watchlist_items" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
        "target_price" numeric(14,2),
        "target_tolerance" numeric(14,2),
        "status" "deal_watchlist_status_enum" NOT NULL DEFAULT 'watching',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        UNIQUE ("user_id", "product_id")
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_deal_watchlist_items_user_status" ON "deal_watchlist_items" ("user_id", "status");`);

    await queryRunner.query(`
      CREATE TYPE "price_alert_type_enum" AS ENUM ('target_reached', 'price_drop_amount', 'price_increase');
    `);
    await queryRunner.query(`
      CREATE TYPE "price_alert_channel_enum" AS ENUM ('app', 'email', 'sms');
    `);
    await queryRunner.query(`
      CREATE TYPE "price_alert_frequency_enum" AS ENUM ('immediate', 'daily_digest', 'weekly_digest');
    `);
    await queryRunner.query(`
      CREATE TYPE "price_alert_status_enum" AS ENUM ('active', 'triggered', 'cancelled');
    `);
    await queryRunner.query(`
      CREATE TABLE "price_alerts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
        "alert_type" "price_alert_type_enum" NOT NULL,
        "target_price" numeric(14,2),
        "channels" "price_alert_channel_enum"[] NOT NULL,
        "frequency" "price_alert_frequency_enum" NOT NULL DEFAULT 'immediate',
        "quiet_hours_start" time,
        "quiet_hours_end" time,
        "status" "price_alert_status_enum" NOT NULL DEFAULT 'active',
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_price_alerts_product_id" ON "price_alerts" ("product_id");`);
    await queryRunner.query(`CREATE INDEX "IDX_price_alerts_user_id" ON "price_alerts" ("user_id");`);

    await queryRunner.query(`
      CREATE TYPE "subscription_plan_enum" AS ENUM ('free', 'pro');
    `);
    await queryRunner.query(`
      CREATE TABLE "user_subscriptions" (
        "user_id" uuid PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
        "plan" "subscription_plan_enum" NOT NULL DEFAULT 'free',
        "watchlist_limit" int,
        "started_at" timestamptz
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "user_subscriptions";`);
    await queryRunner.query(`DROP TYPE "subscription_plan_enum";`);
    await queryRunner.query(`DROP TABLE "price_alerts";`);
    await queryRunner.query(`DROP TYPE "price_alert_status_enum";`);
    await queryRunner.query(`DROP TYPE "price_alert_frequency_enum";`);
    await queryRunner.query(`DROP TYPE "price_alert_channel_enum";`);
    await queryRunner.query(`DROP TYPE "price_alert_type_enum";`);
    await queryRunner.query(`DROP TABLE "deal_watchlist_items";`);
    await queryRunner.query(`DROP TYPE "deal_watchlist_status_enum";`);
    await queryRunner.query(`DROP TABLE "price_history_points";`);
    await queryRunner.query(`DROP TABLE "product_merchant_prices";`);
    await queryRunner.query(`DROP TABLE "merchants";`);
    await queryRunner.query(`DROP TABLE "products";`);
    // Postgres cannot DROP a single enum VALUE — PRICE_ALERT_TRIGGERED
    // remains in notification_type_enum on down-migration, same accepted
    // limitation as Slice 02's CALENDAR_REMINDER.
  }
}
