import { IsEnum, IsString, Length } from "class-validator";
import { AiMemoryCategory } from "../../database/entities/ai-memory-entry.entity";

/**
 * Validates the `remember_fact` tool call's arguments before they ever
 * reach `MemoryService.recordEntry` — the LLM's structured output is
 * untrusted input, exactly like a user-proposed tool call in the main AI
 * Gateway flow (`AiService.handleToolCall`/`ToolRegistry.validate`), never
 * persisted without passing through `class-validator` first (Owner Decision
 * 1/11: "backend validation" boundary between "LLM" and "MemoryService").
 */
export class RememberFactDto {
  @IsEnum(AiMemoryCategory)
  category!: AiMemoryCategory;

  @IsString()
  @Length(1, 300)
  summary!: string;
}
