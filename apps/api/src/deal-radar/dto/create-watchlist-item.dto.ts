import { IsNumber, IsOptional, IsPositive, IsUUID } from "class-validator";

/** CHONAI_API_DB_CONTRACT.md §2: POST /deal-radar/watchlist. */
export class CreateWatchlistItemDto {
  @IsUUID()
  productId!: string;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  targetPrice?: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  tolerance?: number;
}
