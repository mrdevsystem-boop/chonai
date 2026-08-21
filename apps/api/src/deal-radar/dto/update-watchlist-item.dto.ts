import { IsEnum, IsNumber, IsOptional, IsPositive } from "class-validator";
import { DealWatchlistStatus } from "../../database/entities/deal-watchlist-item.entity";

/** CHONAI_API_DB_CONTRACT.md §2: PATCH /deal-radar/watchlist/:id. */
export class UpdateWatchlistItemDto {
  @IsOptional()
  @IsNumber()
  @IsPositive()
  targetPrice?: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  tolerance?: number;

  @IsOptional()
  @IsEnum(DealWatchlistStatus)
  status?: DealWatchlistStatus;
}
