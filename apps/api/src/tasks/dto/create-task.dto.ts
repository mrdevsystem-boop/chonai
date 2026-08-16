import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, Length } from "class-validator";
import { TaskPriority } from "../../database/entities/task.entity";

export class CreateTaskDto {
  @IsUUID()
  familyId!: string;

  @IsString()
  @Length(1, 200)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;

  @IsOptional()
  @IsDateString()
  dueAt?: string;
}
