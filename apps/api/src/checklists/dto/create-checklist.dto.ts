import { IsString, IsUUID, Length } from "class-validator";

export class CreateChecklistDto {
  @IsUUID()
  familyId!: string;

  @IsString()
  @Length(1, 200)
  title!: string;
}
