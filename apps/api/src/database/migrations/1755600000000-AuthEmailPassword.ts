import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * AUTH V1 (Owner decision, 2026-08-23): adds email + password authentication
 * alongside the existing phone/OTP path. Additive-only, per the Owner's
 * explicit instruction — "make it additive/safe, preserve existing users
 * where possible, do not destroy existing authentication data".
 *
 * - `email`/`password_hash` are nullable: existing phone/OTP users have
 *   neither and remain fully valid rows.
 * - `phone` is relaxed from NOT NULL to nullable: a new email+password user
 *   has no phone at registration time. Its existing unique index is
 *   preserved untouched — Postgres unique indexes already permit multiple
 *   NULLs, so this does not weaken the existing phone-uniqueness guarantee
 *   for rows that do have one.
 * - `admin_users` (separate table/entity, C15's deliberately-unrelated RBAC
 *   system) is not touched at all.
 */
export class AuthEmailPassword1755600000000 implements MigrationInterface {
  name = "AuthEmailPassword1755600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "phone" DROP NOT NULL;`);
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN "email" varchar(160);`);
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN "password_hash" varchar(255);`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_users_email" ON "users" ("email") WHERE "email" IS NOT NULL;`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_users_email";`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "password_hash";`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "email";`);
    await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "phone" SET NOT NULL;`);
  }
}
