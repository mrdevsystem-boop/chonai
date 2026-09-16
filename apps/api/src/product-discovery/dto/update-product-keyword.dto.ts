import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

/**
 * `isActive` is deliberately absent — the dedicated `PATCH :id/toggle` route
 * is the only way to flip it (ARCHITECTURE.md §E1), same separation-of-
 * concerns rationale the (reverted) admin-ai-prompts feature already
 * established: a visibility flip is a materially different, separately-
 * audited effect from a text/campaign/order edit.
 */
export class UpdateProductKeywordDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "Từ khóa không được để trống" })
  @MaxLength(100, { message: "Từ khóa tối đa 100 ký tự" })
  text?: string;

  /** Changing `campaign` alone (same text, different merchant) is exactly as valid a use case as changing `text` (ARCHITECTURE.md §E1). */
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "Chiến dịch không được để trống" })
  @MaxLength(100, { message: "Chiến dịch tối đa 100 ký tự" })
  campaign?: string;

  @IsOptional()
  @IsInt()
  order?: number;
}
