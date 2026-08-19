import { IsOptional, IsString, Length } from "class-validator";

export class CreateShoppingItemDto {
  @IsString()
  @Length(1, 200)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  quantity?: string;
}
