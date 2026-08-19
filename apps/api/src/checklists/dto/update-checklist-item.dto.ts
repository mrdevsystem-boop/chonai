import { IsInt, IsOptional, IsString, Length, Min } from "class-validator";

export class UpdateChecklistItemDto {
  @IsOptional()
  @IsString()
  @Length(1, 200)
  label?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}
