import { Injectable } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { TasksService } from "../../tasks/tasks.service";
import { CreateTaskDto } from "../../tasks/dto/create-task.dto";
import { CalendarService } from "../../calendar/calendar.service";
import { CreateEventDto } from "../../calendar/dto/create-event.dto";
import { ChecklistsService } from "../../checklists/checklists.service";
import { CreateChecklistDto } from "../../checklists/dto/create-checklist.dto";
import { ShoppingService } from "../../shopping/shopping.service";
import { CreateShoppingListDto } from "../../shopping/dto/create-shopping-list.dto";
import { RequestContext } from "../../common/request-context";
import { LlmToolDefinition } from "../llm/llm-provider.interface";
import {
  AddChecklistItemToolDto,
  AddShoppingItemToolDto,
  CompleteTaskToolDto,
  CreateCalendarEventToolDto,
  CreateChecklistToolDto,
  CreateShoppingListToolDto,
  CreateTaskToolDto,
} from "./tool-payloads.dto";

export interface ToolValidationResult {
  valid: boolean;
  payload: Record<string, unknown>;
  errors: string[];
}

interface ToolSpec {
  definition: LlmToolDefinition;
  dtoClass: new () => object;
  title: (payload: Record<string, unknown>) => string;
  execute: (userId: string, familyId: string, payload: Record<string, unknown>, ctx: RequestContext) => Promise<string>;
}

/**
 * Central registry of every tool the AI Gateway may propose (Slice 04's
 * "first tool set" — see tool-payloads.dto.ts for scope rationale). Each
 * tool calls the SAME service methods a human-initiated request would
 * (FINAL_AI_CODING_HANDOFF.md §24: "no special bypass path") — so every
 * Slice 03 audit-log/cache-invalidation wiring already built into those
 * services fires automatically here too, with no duplicated logic.
 */
@Injectable()
export class ToolRegistry {
  private readonly specs: Map<string, ToolSpec>;

  constructor(
    private readonly tasks: TasksService,
    private readonly calendar: CalendarService,
    private readonly checklists: ChecklistsService,
    private readonly shopping: ShoppingService
  ) {
    const specList: ToolSpec[] = [
        {
          definition: {
            name: "create_task",
            description: "Create a new task for the family. Use when the user asks to add/create a task or to-do item.",
            parameters: {
              type: "object",
              properties: {
                title: { type: "string", description: "Short task title" },
                description: { type: "string", description: "Optional longer description" },
                dueAt: { type: "string", description: "Optional ISO-8601 due date/time" },
                priority: { type: "string", enum: ["LOW", "NORMAL", "HIGH", "URGENT"] },
              },
              required: ["title"],
            },
          },
          dtoClass: CreateTaskToolDto,
          title: (p) => `Create task: ${p.title as string}`,
          execute: async (userId, familyId, payload, ctx) => {
            const task = await this.tasks.create(userId, { familyId, ...payload } as CreateTaskDto, ctx);
            return `Created task "${task.title}" (id ${task.id}).`;
          },
        },
        {
          definition: {
            name: "complete_task",
            description: "Mark an existing task as completed. Requires the task's id (from context).",
            parameters: {
              type: "object",
              properties: { taskId: { type: "string", description: "UUID of the task to complete" } },
              required: ["taskId"],
            },
          },
          dtoClass: CompleteTaskToolDto,
          title: (p) => `Complete task ${p.taskId as string}`,
          execute: async (userId, _familyId, payload, ctx) => {
            const task = await this.tasks.complete(userId, payload.taskId as string, ctx);
            return `Marked task "${task.title}" as completed.`;
          },
        },
        {
          definition: {
            name: "create_calendar_event",
            description: "Create a new family calendar event. Use when the user asks to schedule/add an event.",
            parameters: {
              type: "object",
              properties: {
                title: { type: "string" },
                description: { type: "string" },
                startAt: { type: "string", description: "ISO-8601 start date/time (required)" },
                endAt: { type: "string", description: "Optional ISO-8601 end date/time" },
              },
              required: ["title", "startAt"],
            },
          },
          dtoClass: CreateCalendarEventToolDto,
          title: (p) => `Create event: ${p.title as string}`,
          execute: async (userId, familyId, payload, ctx) => {
            const event = await this.calendar.create(userId, { familyId, ...payload } as CreateEventDto, ctx);
            return `Created event "${event.title}" (id ${event.id}).`;
          },
        },
        {
          definition: {
            name: "create_checklist",
            description: "Create a new checklist for the family.",
            parameters: { type: "object", properties: { title: { type: "string" } }, required: ["title"] },
          },
          dtoClass: CreateChecklistToolDto,
          title: (p) => `Create checklist: ${p.title as string}`,
          execute: async (userId, familyId, payload, ctx) => {
            const checklist = await this.checklists.create(userId, { familyId, ...payload } as CreateChecklistDto, ctx);
            return `Created checklist "${checklist.title}" (id ${checklist.id}).`;
          },
        },
        {
          definition: {
            name: "add_checklist_item",
            description: "Add an item to an existing checklist. Requires the checklist's id (from context).",
            parameters: {
              type: "object",
              properties: {
                checklistId: { type: "string", description: "UUID of the checklist" },
                label: { type: "string" },
              },
              required: ["checklistId", "label"],
            },
          },
          dtoClass: AddChecklistItemToolDto,
          title: (p) => `Add checklist item: ${p.label as string}`,
          execute: async (userId, _familyId, payload, ctx) => {
            const item = await this.checklists.addItem(userId, payload.checklistId as string, { label: payload.label as string }, ctx);
            return `Added "${item.label}" to the checklist.`;
          },
        },
        {
          definition: {
            name: "create_shopping_list",
            description: "Create a new family shopping list.",
            parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
          },
          dtoClass: CreateShoppingListToolDto,
          title: (p) => `Create shopping list: ${p.name as string}`,
          execute: async (userId, familyId, payload, ctx) => {
            const list = await this.shopping.createList(userId, { familyId, ...payload } as CreateShoppingListDto, ctx);
            return `Created shopping list "${list.name}" (id ${list.id}).`;
          },
        },
        {
          definition: {
            name: "add_shopping_item",
            description: "Add an item to an existing family shopping list. Requires the list's id (from context).",
            parameters: {
              type: "object",
              properties: {
                shoppingListId: { type: "string", description: "UUID of the shopping list" },
                name: { type: "string" },
                quantity: { type: "string", description: "Optional free-text quantity, e.g. '2 hộp'" },
              },
              required: ["shoppingListId", "name"],
            },
          },
          dtoClass: AddShoppingItemToolDto,
          title: (p) => `Add shopping item: ${p.name as string}`,
          execute: async (userId, _familyId, payload, ctx) => {
            const item = await this.shopping.addItem(
              userId,
              payload.shoppingListId as string,
              { name: payload.name as string, quantity: payload.quantity as string | undefined },
              ctx
            );
            return `Added "${item.name}" to the shopping list.`;
          },
        },
    ];
    this.specs = new Map(specList.map((spec) => [spec.definition.name, spec] as const));
  }

  list(): LlmToolDefinition[] {
    return [...this.specs.values()].map((s) => s.definition);
  }

  has(name: string): boolean {
    return this.specs.has(name);
  }

  async validate(name: string, rawArguments: Record<string, unknown>): Promise<ToolValidationResult> {
    const spec = this.specs.get(name);
    if (!spec) return { valid: false, payload: {}, errors: [`Unknown tool: ${name}`] };

    const instance = plainToInstance(spec.dtoClass, rawArguments);
    const errors = await validate(instance, { whitelist: true, forbidNonWhitelisted: true });
    if (errors.length > 0) {
      return { valid: false, payload: {}, errors: errors.map((e) => Object.values(e.constraints ?? {}).join("; ")) };
    }
    return { valid: true, payload: { ...instance } as Record<string, unknown>, errors: [] };
  }

  titleFor(name: string, payload: Record<string, unknown>): string {
    return this.specs.get(name)?.title(payload) ?? name;
  }

  /**
   * Executes a CONFIRMED action's tool call — calls the exact same service
   * method a human-initiated request would (no bypass). Never called
   * directly from the LLM's raw output; only from a validated `ai_actions`
   * row after the user's explicit confirm (§24).
   */
  async execute(name: string, userId: string, familyId: string, payload: Record<string, unknown>, ctx: RequestContext): Promise<string> {
    const spec = this.specs.get(name);
    if (!spec) throw new Error(`Unknown tool: ${name}`);
    return spec.execute(userId, familyId, payload, ctx);
  }
}
