import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Between, Repository } from "typeorm";
import { Family } from "../database/entities/family.entity";
import { Task, TaskStatus } from "../database/entities/task.entity";
import { CalendarEvent } from "../database/entities/calendar-event.entity";
import { Checklist } from "../database/entities/checklist.entity";
import { ShoppingList } from "../database/entities/shopping-list.entity";
import { CacheService } from "../common/cache.service";

const MAX_ITEMS_PER_DOMAIN = 10;

export interface FamilyContext {
  familyName: string;
  tasks: Task[];
  events: CalendarEvent[];
  checklists: Checklist[];
  shoppingLists: ShoppingList[];
}

/**
 * Builds the compact, selective context handed to the LLM for a message
 * turn — Slice 04 rule #7: "Do not send the entire database or entire user
 * profile to the LLM. Build context selectively based on the user's request
 * and authorized Family scope." This queries a handful of small, bounded
 * lists (never the full table) scoped to exactly the family the
 * conversation belongs to, and includes each open Task/Checklist/Shopping
 * list's id so the LLM can reference a specific one in a tool call
 * (`complete_task`, `add_checklist_item`, `add_shopping_item`).
 *
 * Cached briefly (same `cacheTtlSeconds` convention as Slice 03) since a
 * conversation can involve several rapid back-to-back messages that would
 * otherwise rebuild an identical context each time.
 */
@Injectable()
export class ContextBuilderService {
  constructor(
    @InjectRepository(Family) private readonly families: Repository<Family>,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
    @InjectRepository(CalendarEvent) private readonly events: Repository<CalendarEvent>,
    @InjectRepository(Checklist) private readonly checklists: Repository<Checklist>,
    @InjectRepository(ShoppingList) private readonly shoppingLists: Repository<ShoppingList>,
    private readonly cache: CacheService
  ) {}

  /** Structured context — used by getSuggestions() and by build() below. */
  async load(familyId: string): Promise<FamilyContext> {
    return this.cache.getOrSet(`ai:context:${familyId}`, async () => {
      const now = new Date();
      const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

      const [family, tasks, events, checklists, lists] = await Promise.all([
        this.families.findOne({ where: { id: familyId } }),
        this.tasks.find({ where: { familyId, status: TaskStatus.TODO }, order: { dueAt: "ASC" }, take: MAX_ITEMS_PER_DOMAIN }),
        this.events.find({ where: { familyId, startAt: Between(now, weekAhead) }, order: { startAt: "ASC" }, take: MAX_ITEMS_PER_DOMAIN }),
        this.checklists.find({ where: { familyId }, order: { createdAt: "DESC" }, take: MAX_ITEMS_PER_DOMAIN }),
        this.shoppingLists.find({ where: { familyId }, order: { createdAt: "DESC" }, take: MAX_ITEMS_PER_DOMAIN }),
      ]);

      return { familyName: family?.name ?? "(unknown)", tasks, events, checklists, shoppingLists: lists };
    });
  }

  /**
   * Plain-text rendering of the structured context, for the LLM's system
   * prompt. `load()` is cached (CacheService.getOrSet), which JSON-round-trips
   * its return value — on a cache HIT, Date fields (e.g. `startAt`/`dueAt`)
   * come back as plain ISO strings, not Date instances (JSON has no Date
   * type). `new Date(...)` below is not redundant: it normalizes both the
   * cache-miss case (already a Date — re-wrapping is a harmless no-op) and
   * the cache-hit case (a string — this is what actually parses it back
   * into something `.toISOString()` can be called on). Found live: the
   * first call to a family's context works (cache miss, real Date), an
   * immediately-following call within the cache TTL threw `TypeError:
   * e.startAt.toISOString is not a function` (cache hit, string) — see
   * SLICE_04_IMPLEMENTATION_REPORT.md.
   */
  async buildPromptText(familyId: string): Promise<string> {
    const ctx = await this.load(familyId);
    const lines: string[] = [`Family: ${ctx.familyName}`];

    lines.push(
      ctx.tasks.length > 0
        ? `Open tasks (id: title, due):\n${ctx.tasks.map((t) => `- ${t.id}: ${t.title}${t.dueAt ? ` (due ${new Date(t.dueAt).toISOString()})` : ""}`).join("\n")}`
        : "Open tasks: none"
    );
    lines.push(
      ctx.events.length > 0
        ? `Upcoming events (id: title, start):\n${ctx.events.map((e) => `- ${e.id}: ${e.title} (starts ${new Date(e.startAt).toISOString()})`).join("\n")}`
        : "Upcoming events: none"
    );
    lines.push(
      ctx.checklists.length > 0
        ? `Checklists (id: title):\n${ctx.checklists.map((c) => `- ${c.id}: ${c.title}`).join("\n")}`
        : "Checklists: none"
    );
    lines.push(
      ctx.shoppingLists.length > 0
        ? `Shopping lists (id: name):\n${ctx.shoppingLists.map((l) => `- ${l.id}: ${l.name}`).join("\n")}`
        : "Shopping lists: none"
    );

    return lines.join("\n\n");
  }
}
