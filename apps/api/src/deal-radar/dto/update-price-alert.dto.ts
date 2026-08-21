import { Type } from "class-transformer";
import { ArrayMinSize, ArrayUnique, IsArray, IsEnum, IsNumber, IsOptional, IsPositive, ValidateNested } from "class-validator";
import { PriceAlertChannel, PriceAlertFrequency } from "../../database/entities/price-alert.entity";
import { QuietHoursDto } from "./quiet-hours.dto";

/** CHONAI_API_DB_CONTRACT.md §2: PATCH /deal-radar/price-alerts/:id. */
export class UpdatePriceAlertDto {
  @IsOptional()
  @IsNumber()
  @IsPositive()
  targetPrice?: number;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsEnum(PriceAlertChannel, { each: true })
  channels?: PriceAlertChannel[];

  @IsOptional()
  @IsEnum(PriceAlertFrequency)
  frequency?: PriceAlertFrequency;

  @IsOptional()
  @ValidateNested()
  @Type(() => QuietHoursDto)
  quietHours?: QuietHoursDto;
}
