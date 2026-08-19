import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, Length } from "class-validator";
import { TaskPriority } from "../../database/entities/task.entity";

/**
 * One DTO per AI tool (Slice 04's "first tool set" — 7 tools mapping
 * directly to the Family-scoped domains already built in Slices 01-03:
 * Tasks, Calendar, Checklists, Family Shopping List. No canonical doc lists
 * exact tool names/schemas, so this set is an Appendix-F-delegated
 * implementation choice, not a product decision — deliberately narrow
 * (create + one safe follow-on action per domain) rather than exposing
 * every possible mutation (e.g. no task/event delete, no family-membership
 * tools) to keep the AI's blast radius small for a first iteration.
 *
 * These mirror the existing controller DTOs (tasks/calendar/checklists/
 * shopping) but omit `familyId`/target-list-selection fields that are
 * supplied by the conversation's own scope or by context the Gateway
 * already gave the model — never invented fields beyond what each domain's
 * approved `Create*Dto` already accepts.
 */

export class CreateTaskToolDto {
  @IsString()
  @Length(1, 200)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;
}

export class CompleteTaskToolDto {
  @IsUUID()
  taskId!: string;
}

export class CreateCalendarEventToolDto {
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
}

export class CreateChecklistToolDto {
  @IsString()
  @Length(1, 200)
  title!: string;
}

export class AddChecklistItemToolDto {
  @IsUUID()
  checklistId!: string;

  @IsString()
  @Length(1, 200)
  label!: string;
}

export class CreateShoppingListToolDto {
  @IsString()
  @Length(1, 200)
  name!: string;
}

export class AddShoppingItemToolDto {
  @IsUUID()
  shoppingListId!: string;

  @IsString()
  @Length(1, 200)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(1, 50)
  quantity?: string;
}
