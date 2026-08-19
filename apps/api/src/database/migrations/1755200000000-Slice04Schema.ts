import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Slice 04 schema (IMPLEMENTATION_PLAN.md Slice 04 / DATABASE.md):
 * ai_conversations, ai_messages, ai_actions, ai_tool_calls. Matches the
 * entities under src/database/entities/ exactly. Hand-authored (same
 * reason as Slice 01-03's migrations — see docs/DECISIONS.md). Preserves
 * all Slice 01-03 tables/data untouched — this migration only ever CREATEs
 * new objects.
 */
export class Slice04Schema1755200000000 implements MigrationInterface {
  name = "Slice04Schema1755200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "ai_action_status_enum" AS ENUM ('PROPOSED', 'CONFIRMED', 'EXECUTING', 'COMPLETED', 'FAILED', 'CANCELLED');
    `);

    await queryRunner.query(`
      CREATE TABLE "ai_conversations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "family_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "title" varchar(200),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_ai_conversations_user_family" ON "ai_conversations" ("user_id", "family_id");`);

    await queryRunner.query(`
      CREATE TABLE "ai_messages" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "conversation_id" uuid NOT NULL REFERENCES "ai_conversations"("id") ON DELETE CASCADE,
        "role" varchar(16) NOT NULL,
        "content" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_ai_messages_conversation_created" ON "ai_messages" ("conversation_id", "created_at");`);

    await queryRunner.query(`
      CREATE TABLE "ai_actions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "conversation_id" uuid NOT NULL REFERENCES "ai_conversations"("id") ON DELETE CASCADE,
        "family_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "action_type" varchar(80) NOT NULL,
        "title" varchar(200) NOT NULL,
        "description" text,
        "payload" jsonb NOT NULL,
        "status" "ai_action_status_enum" NOT NULL DEFAULT 'PROPOSED',
        "result_summary" text,
        "error_message" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_ai_actions_family_id" ON "ai_actions" ("family_id");`);
    await queryRunner.query(`CREATE INDEX "IDX_ai_actions_user_id" ON "ai_actions" ("user_id");`);

    await queryRunner.query(`
      CREATE TABLE "ai_tool_calls" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "action_id" uuid NOT NULL REFERENCES "ai_actions"("id") ON DELETE CASCADE,
        "tool_name" varchar(80) NOT NULL,
        "raw_arguments" jsonb NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_ai_tool_calls_action_id" ON "ai_tool_calls" ("action_id");`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "ai_tool_calls";`);
    await queryRunner.query(`DROP TABLE "ai_actions";`);
    await queryRunner.query(`DROP TABLE "ai_messages";`);
    await queryRunner.query(`DROP TABLE "ai_conversations";`);
    await queryRunner.query(`DROP TYPE "ai_action_status_enum";`);
  }
}
