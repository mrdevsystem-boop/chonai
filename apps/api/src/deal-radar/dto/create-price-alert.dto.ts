import { Type } from "class-transformer";
import { ArrayMinSize, ArrayUnique, IsArray, IsEnum, IsNumber, IsOptional, IsPositive, IsUUID, ValidateNested } from "class-validator";
import { PriceAlertChannel, PriceAlertFrequency, PriceAlertType } from "../../database/entities/price-alert.entity";
import { QuietHoursDto } from "./quiet-hours.dto";

/** CHONAI_API_DB_CONTRACT.md §2: POST /deal-radar/price-alerts. */
export class CreatePriceAlertDto {
  @IsUUID()
  productId!: string;

  @IsEnum(PriceAlertType)
  alertType!: PriceAlertType;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  targetPrice?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsEnum(PriceAlertChannel, { each: true })
  channels!: PriceAlertChannel[];

  @IsEnum(PriceAlertFrequency)
  frequency!: PriceAlertFrequency;

  @IsOptional()
  @ValidateNested()
  @Type(() => QuietHoursDto)
  quietHours?: QuietHoursDto;
}
