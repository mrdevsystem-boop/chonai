import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Slice 01 schema (IMPLEMENTATION_PLAN.md §35): users, families,
 * family_members, family_invitations, tasks, notifications, audit_logs,
 * admin_users. Matches the entities under src/database/entities/ exactly —
 * field names, enums, and indexes are not re-derived here, only mirrored.
 * Hand-authored (not TypeORM-CLI-generated) because no local DB connection
 * was available on this machine to diff against at authoring time (see
 * docs/DECISIONS.md D5) — reviewed by hand against every entity instead.
 */
export class InitSlice01Schema1755000000000 implements MigrationInterface {
  name = "InitSlice01Schema1755000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "phone" varchar(32) NOT NULL,
        "display_name" varchar(120),
        "avatar" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "deleted_at" timestamptz
      );
      CREATE UNIQUE INDEX "IDX_users_phone" ON "users" ("phone");
    `);

    await queryRunner.query(`
      CREATE TABLE "families" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(120) NOT NULL,
        "owner_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "deleted_at" timestamptz
      );
    `);

    await queryRunner.query(`
      CREATE TYPE "family_role_enum" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');
      CREATE TABLE "family_members" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "family_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "role" "family_role_enum" NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "FK_family_members_family" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_family_members_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      );
      CREATE INDEX "IDX_family_members_family_id" ON "family_members" ("family_id");
      CREATE UNIQUE INDEX "IDX_family_members_family_user" ON "family_members" ("family_id", "user_id");
    `);

    await queryRunner.query(`
      CREATE TYPE "invitation_status_enum" AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED');
      CREATE TABLE "family_invitations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "family_id" uuid NOT NULL,
        "invited_by" uuid NOT NULL,
        "phone" varchar(32) NOT NULL,
        "token" varchar(64) NOT NULL,
        "status" "invitation_status_enum" NOT NULL DEFAULT 'PENDING',
        "expires_at" timestamptz NOT NULL,
        "used_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "FK_family_invitations_family" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_family_invitations_invited_by" FOREIGN KEY ("invited_by") REFERENCES "users"("id") ON DELETE CASCADE
      );
      CREATE INDEX "IDX_family_invitations_family_id" ON "family_invitations" ("family_id");
      CREATE UNIQUE INDEX "IDX_family_invitations_token" ON "family_invitations" ("token");
    `);

    await queryRunner.query(`
      CREATE TYPE "task_priority_enum" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');
      CREATE TYPE "task_status_enum" AS ENUM ('TODO', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
      CREATE TABLE "tasks" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "family_id" uuid NOT NULL,
        "title" varchar(200) NOT NULL,
        "description" text,
        "assignee_id" uuid,
        "created_by" uuid NOT NULL,
        "priority" "task_priority_enum" NOT NULL DEFAULT 'NORMAL',
        "status" "task_status_enum" NOT NULL DEFAULT 'TODO',
        "due_at" timestamptz,
        "completed_at" timestamptz,
        "cancelled_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "FK_tasks_family" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE
      );
      CREATE INDEX "IDX_tasks_family_status" ON "tasks" ("family_id", "status");
      CREATE INDEX "IDX_tasks_family_assignee" ON "tasks" ("family_id", "assignee_id");
      CREATE INDEX "IDX_tasks_family_due" ON "tasks" ("family_id", "due_at");
    `);

    await queryRunner.query(`
      CREATE TYPE "notification_type_enum" AS ENUM ('TASK_ASSIGNED', 'TASK_COMPLETED', 'FAMILY_INVITATION');
      CREATE TABLE "notifications" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "dedupe_key" varchar(200),
        "user_id" uuid NOT NULL,
        "family_id" uuid,
        "type" "notification_type_enum" NOT NULL,
        "title" varchar(200) NOT NULL,
        "body" text,
        "metadata" jsonb,
        "read_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_notifications_user_read" ON "notifications" ("user_id", "read_at");
      CREATE UNIQUE INDEX "IDX_notifications_dedupe_key" ON "notifications" ("dedupe_key") WHERE "dedupe_key" IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE "audit_logs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "actor_user_id" uuid,
        "actor_type" varchar(32) NOT NULL,
        "action" varchar(80) NOT NULL,
        "resource_type" varchar(80) NOT NULL,
        "resource_id" varchar(80),
        "family_id" uuid,
        "request_id" varchar(80) NOT NULL,
        "ip_address" varchar(64),
        "user_agent" text,
        "metadata" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX "IDX_audit_logs_family_id" ON "audit_logs" ("family_id");
      CREATE INDEX "IDX_audit_logs_actor_user_id" ON "audit_logs" ("actor_user_id");
    `);

    await queryRunner.query(`
      CREATE TYPE "admin_role_enum" AS ENUM ('PLATFORM_VIEWER', 'PLATFORM_SUPPORT', 'PLATFORM_ADMIN');
      CREATE TABLE "admin_users" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "email" varchar(160) NOT NULL,
        "display_name" varchar(120) NOT NULL,
        "password_hash" varchar(255) NOT NULL,
        "role" "admin_role_enum" NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX "IDX_admin_users_email" ON "admin_users" ("email");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "admin_users";`);
    await queryRunner.query(`DROP TYPE "admin_role_enum";`);
    await queryRunner.query(`DROP TABLE "audit_logs";`);
    await queryRunner.query(`DROP TABLE "notifications";`);
    await queryRunner.query(`DROP TYPE "notification_type_enum";`);
    await queryRunner.query(`DROP TABLE "tasks";`);
    await queryRunner.query(`DROP TYPE "task_status_enum";`);
    await queryRunner.query(`DROP TYPE "task_priority_enum";`);
    await queryRunner.query(`DROP TABLE "family_invitations";`);
    await queryRunner.query(`DROP TYPE "invitation_status_enum";`);
    await queryRunner.query(`DROP TABLE "family_members";`);
    await queryRunner.query(`DROP TYPE "family_role_enum";`);
    await queryRunner.query(`DROP TABLE "families";`);
    await queryRunner.query(`DROP TABLE "users";`);
  }
}
