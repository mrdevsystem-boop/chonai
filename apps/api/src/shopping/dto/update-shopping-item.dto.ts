import { IsEnum, IsOptional, IsString, Length } from "class-validator";
import { ShoppingItemStatus } from "../../database/entities/shopping-item.entity";

export class UpdateShoppingItemDto {
  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  quantity?: string;

  /** B3: CANCELLED is a valid, storable status — no UI/filter treatment invented here. */
  @IsOptional()
  @IsEnum(ShoppingItemStatus)
  status?: ShoppingItemStatus;
}
