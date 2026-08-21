import { ArrayMaxSize, IsArray, IsOptional, IsString, Length } from "class-validator";

/**
 * Slice 08 Owner Decision 5: only these 3 fields are ever accepted here.
 * `purchaseTimeOfDay`/`productPriority`/`comparesPriceBeforeBuying`/
 * `tracksPriceBeforeBuying` are deliberately NOT declared on this DTO —
 * the global `ValidationPipe({ whitelist: true })` strips any such field
 * from the request body before it ever reaches the service, so a client
 * sending them has no effect rather than silently mutating a reserved column.
 */
export class PatchPreferencesDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  interests?: string[];

  @IsOptional()
  @IsString()
  @Length(0, 100)
  budgetRange?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  preferredChannels?: string[];
}
