import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Slice 02 schema (IMPLEMENTATION_PLAN.md §35 / SLICE_02_READINESS_REVIEW.md
 * §5): calendar_events, event_members, checklists, checklist_items,
 * shopping_lists, shopping_items. Matches the entities under
 * src/database/entities/ exactly. Hand-authored (same reason as Slice 01's
 * migration — see docs/DECISIONS.md) and reviewed by hand against every
 * entity. Preserves all Slice 01 tables/data untouched — this migration
 * only ever CREATEs new objects.
 */
export class Slice02Schema1755100000000 implements MigrationInterface {
  name = "Slice02Schema1755100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Extends the Slice 01 `notification_type_enum` with a new value for
    // calendar reminders (RemindersProcessor). Additive only — does not
    // touch any existing Slice 01 row, table, or other enum value. Not
    // used within this same migration transaction, so this is safe under
    // Postgres's "ALTER TYPE ... ADD VALUE" same-transaction restriction.
    await queryRunner.query(`ALTER TYPE "notification_type_enum" ADD VALUE 'CALENDAR_REMINDER';`);

    await queryRunner.query(`
      CREATE TABLE "calendar_events" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "family_id" uuid NOT NULL,
        "title" varchar(200) NOT NULL,
        "description" text,
        "start_at" timestamptz NOT NULL,
        "end_at" timestamptz,
        "created_by" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "FK_calendar_events_family" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE
      );
      CREATE INDEX "IDX_calendar_events_family_start" ON "calendar_events" ("family_id", "start_at");
    `);

    await queryRunner.query(`
      CREATE TABLE "event_members" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "event_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "FK_event_members_event" FOREIGN KEY ("event_id") REFERENCES "calendar_events"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_event_members_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      );
      CREATE INDEX "IDX_event_members_event_id" ON "event_members" ("event_id");
      CREATE UNIQUE INDEX "IDX_event_members_event_user" ON "event_members" ("event_id", "user_id");
    `);

    await queryRunner.query(`
      CREATE TABLE "checklists" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "family_id" uuid NOT NULL,
        "title" varchar(200) NOT NULL,
        "created_by" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "FK_checklists_family" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "checklist_items" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "checklist_id" uuid NOT NULL,
        "label" varchar(200) NOT NULL,
        "position" integer NOT NULL,
        "completed_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "FK_checklist_items_checklist" FOREIGN KEY ("checklist_id") REFERENCES "checklists"("id") ON DELETE CASCADE
      );
      CREATE INDEX "IDX_checklist_items_checklist_position" ON "checklist_items" ("checklist_id", "position");
    `);

    await queryRunner.query(`
      CREATE TABLE "shopping_lists" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "family_id" uuid NOT NULL,
        "name" varchar(200) NOT NULL,
        "created_by" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "FK_shopping_lists_family" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "shopping_item_status_enum" AS ENUM ('NEEDED', 'IN_CART', 'PURCHASED', 'CANCELLED');
      CREATE TABLE "shopping_items" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "shopping_list_id" uuid NOT NULL,
        "name" varchar(200) NOT NULL,
        "quantity" varchar(50),
        "status" "shopping_item_status_enum" NOT NULL DEFAULT 'NEEDED',
        "created_by" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "FK_shopping_items_list" FOREIGN KEY ("shopping_list_id") REFERENCES "shopping_lists"("id") ON DELETE CASCADE
      );
      CREATE INDEX "IDX_shopping_items_list_status" ON "shopping_items" ("shopping_list_id", "status");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "shopping_items";`);
    await queryRunner.query(`DROP TYPE "shopping_item_status_enum";`);
    await queryRunner.query(`DROP TABLE "shopping_lists";`);
    await queryRunner.query(`DROP TABLE "checklist_items";`);
    await queryRunner.query(`DROP TABLE "checklists";`);
    await queryRunner.query(`DROP TABLE "event_members";`);
    await queryRunner.query(`DROP TABLE "calendar_events";`);
  }
}
