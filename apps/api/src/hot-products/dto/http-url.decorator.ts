import { applyDecorators } from "@nestjs/common";
import { IsString, IsUrl, MaxLength } from "class-validator";
import { Transform } from "class-transformer";

/** trim; empty string -> null (so "clear this field" works from a plain form input). Non-strings pass through to validation. */
export const EmptyStringToNull = () => Transform(({ value }) => (typeof value === "string" ? value.trim() || null : value));

/** trim only (required string fields: empty stays empty and fails @IsNotEmpty). */
export const TrimString = () => Transform(({ value }) => (typeof value === "string" ? value.trim() : value));

/**
 * http(s)-only absolute URL (ARCHITECTURE.md: "override: http(s) only").
 * `javascript:`, `data:`, `file:` and scheme-less strings are rejected; the
 * Web renders these as `<a href>`/`<img src>` so this is also an XSS gate.
 */
export function IsHttpUrl(message: string, maxLength = 2000) {
  return applyDecorators(
    IsString({ message }),
    MaxLength(maxLength, { message: `Đường dẫn tối đa ${maxLength} ký tự` }),
    IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: true, require_valid_protocol: true }, { message })
  );
}
