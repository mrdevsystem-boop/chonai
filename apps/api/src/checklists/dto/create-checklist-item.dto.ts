import { IsString, Length } from "class-validator";

export class CreateChecklistItemDto {
  @IsString()
  @Length(1, 200)
  label!: string;
}
