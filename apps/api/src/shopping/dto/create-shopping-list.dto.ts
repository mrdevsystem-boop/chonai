import { IsString, IsUUID, Length } from "class-validator";

export class CreateShoppingListDto {
  @IsUUID()
  familyId!: string;

  @IsString()
  @Length(1, 200)
  name!: string;
}
