import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * accept-invitation feature (ARCHITECTURE.md Revision 4 §E "Schema additions,
 * full list" / IMPLEMENTATION_PLAN.md Wave 1, W1-1): five additive schema
 * changes, all shipping in this one migration per the Owner's Step 2D
 * "one wave" sequencing decision. Nothing here modifies or drops any
 * existing column, table, or row.
 *
 * 1. `invitation_status_enum` ADD VALUE 'DECLINED' — precedented exactly by
 *    `1755100000000-Slice02Schema.ts` (`notification_type_enum` ADD VALUE
 *    'CALENDAR_REMINDER') and `1755300000000-Slice06Schema.ts`
 *    (`notification_type_enum` ADD VALUE 'PRICE_ALERT_TRIGGERED'). Run as its
 *    own statement, not combined in the same transaction as anything that
 *    reads the new value back — required by Postgres.
 *    Uses `IF NOT EXISTS` (one deliberate, flagged deviation from the two
 *    precedents' literal syntax, PG 9.6+, safe on this project's PG16):
 *    because `down()` cannot remove the enum value (see below), a
 *    revert-then-reapply cycle — exactly what this feature's own
 *    verification step exercises — would otherwise fail on re-apply with
 *    "enum label already exists". `IF NOT EXISTS` makes `up()` idempotent
 *    against that specific case without changing the resulting schema in
 *    any way; discovered and reported during Wave 1 verification, not
 *    invented to route around a design decision.
 * 2. `family_invitations.phone` relaxed `NOT NULL` -> nullable — precedented
 *    exactly by `1755600000000-AuthEmailPassword.ts`'s identical treatment of
 *    `users.phone`.
 * 3. `family_invitations.email varchar(160) NULL` (new column) — P0
 *    (ARCHITECTURE §D2): an invitation may now target an email instead of a
 *    phone.
 * 4. `family_invitations.resolved_by_user_id uuid NULL REFERENCES
 *    users(id) ON DELETE SET NULL` (new column) — idempotency aid for the
 *    accept/decline classification engine (ARCHITECTURE §D3), set on any
 *    accept/decline transition, never on a lazy EXPIRED flip.
 * 5. `CHECK (phone IS NOT NULL OR email IS NOT NULL)` on `family_invitations`
 *    — P0's "at-least-one-of" validation rule (ARCHITECTURE §D2, Owner
 *    decision Step 2D #9), enforced at the DB level in addition to the DTO.
 *    Safe against every existing row: every row today has `phone NOT NULL`
 *    (unchanged until the preceding statement in this same migration relaxes
 *    it), so every existing row already satisfies the CHECK independent of
 *    `email`. Confirmed live immediately before authoring this migration:
 *    `SELECT count(*) FROM family_invitations WHERE phone IS NULL;` -> 0
 *    (W0-2).
 */
export class AcceptInvitationSchema1755700000000 implements MigrationInterface {
  name = "AcceptInvitationSchema1755700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Must be its own statement — Postgres does not allow ADD VALUE to be
    // used within the same transaction it was added in. Same discipline as
    // the two precedent migrations above.
    await queryRunner.query(`ALTER TYPE "invitation_status_enum" ADD VALUE IF NOT EXISTS 'DECLINED';`);

    await queryRunner.query(`ALTER TABLE "family_invitations" ALTER COLUMN "phone" DROP NOT NULL;`);
    await queryRunner.query(`ALTER TABLE "family_invitations" ADD COLUMN "email" varchar(160);`);
    await queryRunner.query(
      `ALTER TABLE "family_invitations" ADD COLUMN "resolved_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL;`,
    );
    await queryRunner.query(
      `ALTER TABLE "family_invitations" ADD CONSTRAINT "CHK_family_invitations_phone_or_email" CHECK ("phone" IS NOT NULL OR "email" IS NOT NULL);`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "family_invitations" DROP CONSTRAINT "CHK_family_invitations_phone_or_email";`);
    await queryRunner.query(`ALTER TABLE "family_invitations" DROP COLUMN "resolved_by_user_id";`);
    await queryRunner.query(`ALTER TABLE "family_invitations" DROP COLUMN "email";`);
    await queryRunner.query(`ALTER TABLE "family_invitations" ALTER COLUMN "phone" SET NOT NULL;`);
    // Postgres cannot DROP a single enum VALUE — 'DECLINED' remains in
    // invitation_status_enum on down-migration, same accepted limitation as
    // Slice 02's CALENDAR_REMINDER / Slice 06's PRICE_ALERT_TRIGGERED.
  }
}
