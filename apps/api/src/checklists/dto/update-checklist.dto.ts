import { IsString, Length } from "class-validator";

export class UpdateChecklistDto {
  @IsString()
  @Length(1, 200)
  title!: string;
}
