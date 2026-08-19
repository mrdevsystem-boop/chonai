import { ArrayUnique, IsArray, IsDateString, IsOptional, IsString, IsUUID, Length } from "class-validator";

export class CreateEventDto {
  @IsUUID()
  familyId!: string;

  @IsString()
  @Length(1, 200)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsDateString()
  startAt!: string;

  @IsOptional()
  @IsDateString()
  endAt?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  attendeeIds?: string[];
}
