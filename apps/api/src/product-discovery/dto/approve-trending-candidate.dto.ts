import { IsNotEmpty, IsString, MaxLength } from "class-validator";

/**
 * Feature: trending-keywords (ARCHITECTURE.md Decision 3). Same shape/rule
 * as `CreateProductKeywordDto.campaign` — the Accesstrade merchant identifier
 * the resulting `ai_search_keywords` row will be scoped to. Not validated
 * against a local enum/whitelist — Accesstrade owns the campaign catalog,
 * not CHỌNAI. Required because the Owner's explicit decision is: never
 * auto-guess a campaign, ever (see ARCHITECTURE.md "Origin").
 */
export class ApproveTrendingCandidateDto {
  @IsString()
  @IsNotEmpty({ message: "Chiến dịch không được để trống" })
  @MaxLength(100, { message: "Chiến dịch tối đa 100 ký tự" })
  campaign!: string;
}
