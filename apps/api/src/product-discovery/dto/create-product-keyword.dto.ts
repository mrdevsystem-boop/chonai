import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateProductKeywordDto {
  @IsString()
  @IsNotEmpty({ message: "Từ khóa không được để trống" })
  @MaxLength(100, { message: "Từ khóa tối đa 100 ký tự" })
  text!: string;

  /**
   * The Accesstrade merchant identifier this keyword is scoped to (e.g.
   * "lazada", "30shine_store") — required together with `text` since
   * Accesstrade has no server-side free-text search (ARCHITECTURE.md §B1/
   * §E1). Not validated against a local enum/whitelist — Accesstrade owns
   * the campaign catalog.
   */
  @IsString()
  @IsNotEmpty({ message: "Chiến dịch không được để trống" })
  @MaxLength(100, { message: "Chiến dịch tối đa 100 ký tự" })
  campaign!: string;

  @IsOptional()
  @IsInt()
  order?: number;
}
