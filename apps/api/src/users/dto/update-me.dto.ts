import { IsOptional, IsString, IsUrl, Length, ValidateIf } from "class-validator";

/**
 * C3 (OPEN_ISSUES.md, APPROVED): "Add PATCH /users/me, fields limited to
 * displayName, avatar." Slice 05 owner decision reaffirms this exact scope —
 * no other field may be added here (phone/role/etc. are never editable via
 * this endpoint).
 */
export class UpdateMeDto {
  @IsOptional()
  @IsString()
  @Length(1, 120)
  displayName?: string;

  /** Free-text URL, per the design (a simple avatar-image reference) — no object-storage upload flow exists in this project, so this is a URL string, not a file field. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== "")
  @IsUrl({}, { message: "avatar must be a valid URL" })
  avatar?: string | null;
}
