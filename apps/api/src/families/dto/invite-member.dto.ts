import { IsEmail, IsOptional, IsString, Matches } from "class-validator";
import { Transform } from "class-transformer";
import { normalizePhone } from "../../common/phone.util";
import { normalizeEmail } from "../../common/email.util";
import { AtLeastOneOf } from "../../common/validators/at-least-one-of.decorator";

/**
 * P0 (ARCHITECTURE.md Revision 4 §D2, Owner decision Step 2D #9): accepts
 * phone OR email — phone-only, email-only, or both are valid; rejected only
 * when both are absent/invalid. Each identifier keeps its own pre-existing
 * normalization/validation rule unchanged: `phone`'s `@Matches` regex is
 * unmodified from the pre-P0 DTO; `email` reuses class-validator's standard
 * `@IsEmail`, the same "standard email validator" convention already used by
 * `RegisterDto`/`LoginDto`. No new per-field format rule is introduced.
 */
export class InviteMemberDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (value ? normalizePhone(value) : value))
  @Matches(/^\+[0-9]{8,15}$/, { message: "phone must be a valid phone number" })
  phone?: string;

  @IsOptional()
  @IsEmail({}, { message: "email must be a valid email address" })
  @Transform(({ value }) => (value ? normalizeEmail(value) : value))
  email?: string;

  /**
   * Marker-only field — never sent by a client, never read anywhere else.
   * It exists solely to host the at-least-one-of check without that check
   * being gated out by `phone`/`email`'s own `@IsOptional()` (see
   * `at-least-one-of.decorator.ts` for why this can't be attached directly
   * to either field).
   */
  @AtLeastOneOf(["phone", "email"], { message: "phone or email must be provided" })
  private readonly atLeastOnePresent?: unknown;
}
