import { IsString, Length } from "class-validator";

export class CreateFamilyDto {
  @IsString()
  @Length(1, 120)
  name!: string;
}
