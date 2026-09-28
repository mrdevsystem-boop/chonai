import { BadGatewayException, BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { ConfigService } from "@nestjs/config";
import { Queue } from "bullmq";
import { Repository } from "typeorm";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { AppConfig } from "../config/configuration";
import { AiConversation } from "../database/entities/ai-conversation.entity";
import { AiMessage } from "../database/entities/ai-message.entity";
import { AiAction, AiActionStatus } from "../database/entities/ai-action.entity";
import { AiToolCall } from "../database/entities/ai-tool-call.entity";
import { FamilyMember } from "../database/entities/family-member.entity";
import { RequestContext } from "../common/request-context";
import { RateLimitService } from "../common/rate-limit.service";
import { TooManyRequestsException } from "../common/exceptions/too-many-requests.exception";
import { AuditService } from "../audit/audit.service";
import { ShoppingCatalogService } from "../shopping-catalog/shopping-catalog.service";
import { BusinessService } from "../business/business.service";
import { MemoryService } from "../ai-memory/memory.service";
import { RememberFactDto } from "../ai-memory/dto/remember-fact.dto";
import { AiMemoryCategory } from "../database/entities/ai-memory-entry.entity";
import { ProductDiscoveryService, PublicDiscoveredProduct } from "../product-discovery/product-discovery.service";
import { ContextBuilderService } from "./context-builder.service";
import { ToolRegistry } from "./tools/tool-registry";
import { LLM_PROVIDER, LLMProvider, LlmCompletionRequest, LlmCompletionResult, LlmMessage, LlmToolDefinition } from "./llm/llm-provider.interface";
import { AI_ACTIONS_QUEUE, AiActionJob } from "./queue/ai-actions.constants";
import { MetricsService } from "../observability/metrics.service";

const MAX_HISTORY_MESSAGES = 20;

const SYSTEM_PROMPT = [
  "You are the CHỌNAI family assistant. You help the user manage their family's tasks, calendar, checklists, and shopping list.",
  "You can propose exactly one tool call per turn when the user asks you to create or change something; otherwise reply in plain text.",
  "Never claim to have done something you have not — a tool call only PROPOSES an action; it is not executed until the user explicitly confirms it.",
  "Only reference task/checklist/shopping-list ids that appear in the context below — never invent an id.",
  "Reply in the same language the user writes in (Vietnamese or English).",
].join(" ");

/**
 * Slice 08 Owner Decision 1: `AI Gateway → LLM → structured memory
 * candidate → backend validation → MemoryService → ai_memory_entries`.
 * A single-purpose function tool, structurally identical to how the main
 * conversation flow proposes a domain tool call (`ToolRegistry`) — the LLM
 * never writes `ai_memory_entries` itself, it only ever returns this
 * structured shape, which `AiService.tryExtractMemory` validates
 * (`RememberFactDto`) before calling `MemoryService.recordEntry`.
 */
const REMEMBER_FACT_TOOL: LlmToolDefinition = {
  name: "remember_fact",
  description:
    "Call this only if the user's message revealed a durable, useful fact CHỌNAI should remember for future personalization — a shopping interest, a family-context detail, a business need, or a stated preference. Do not call this for routine task/calendar/checklist requests or small talk.",
  parameters: {
    type: "object",
    properties: {
      category: { type: "string", enum: ["shopping", "family", "business", "preferences"] },
      summary: { type: "string", description: "A short (<=300 char), neutral, third-person summary of the fact to remember." },
    },
    required: ["category", "summary"],
  },
};

const MEMORY_EXTRACTION_SYSTEM_PROMPT =
  "You are CHỌNAI's memory-extraction step, reviewing one user message in isolation from the rest of the conversation. Decide whether it reveals a durable, useful fact worth remembering long-term. If yes, call remember_fact with a short summary. If not, do not call any tool.";

/**
 * Feature: ai-product-search (ARCHITECTURE.md Decision 1). Deliberately NOT
 * registered in `ToolRegistry` — that flow exists for tools which MUTATE
 * family data and need human PROPOSED/CONFIRM approval. A product search
 * mutates nothing, so this tool executes inline, synchronously, in the same
 * turn (see `handleToolCall`'s `search_products` branch) — no `AiAction`
 * row, no `AiToolCall` row, no queue. Passed to the LLM alongside
 * `this.toolRegistry.list()` in `sendMessage`'s completion call, same as
 * `REMEMBER_FACT_TOOL` above is a tool outside that main array.
 */
const SEARCH_PRODUCTS_TOOL: LlmToolDefinition = {
  name: "search_products",
  description:
    "Call this when the user asks to find, search for, compare, or get information about a specific product or product category (e.g. 'tìm iPhone giá tốt', 'có laptop gaming nào không'). Never call this for task/calendar/checklist/shopping-list requests — those have their own tools.",
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", description: "The product or product category the user is looking for, in their own words." },
    },
    required: ["query"],
  },
};

/** Cap for `search_products` results — enough to feel useful in a chat bubble, not a wall of cards (ARCHITECTURE.md Decision 1). */
const SEARCH_PRODUCTS_CHAT_LIMIT = 8;

/** Cap for `GET /ai/products/for-you` — ARCHITECTURE.md Decision 3 step 3. */
const FOR_YOU_LIMIT = 12;

/**
 * AI Gateway (FINAL_AI_CODING_HANDOFF.md §24): Client → Backend → AI Gateway
 * → LLM Provider. Every mutation this Gateway can cause goes through
 * ToolRegistry → the same Tasks/Calendar/Checklists/Shopping service a
 * human-initiated request would hit (no bypass) — see tool-registry.ts.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @InjectRepository(AiConversation) private readonly conversations: Repository<AiConversation>,
    @InjectRepository(AiMessage) private readonly messages: Repository<AiMessage>,
    @InjectRepository(AiAction) private readonly actions: Repository<AiAction>,
    @InjectRepository(AiToolCall) private readonly toolCalls: Repository<AiToolCall>,
    @InjectRepository(FamilyMember) private readonly familyMembers: Repository<FamilyMember>,
    @InjectQueue(AI_ACTIONS_QUEUE) private readonly actionsQueue: Queue<AiActionJob>,
    @Inject(LLM_PROVIDER) private readonly llm: LLMProvider,
    private readonly contextBuilder: ContextBuilderService,
    private readonly toolRegistry: ToolRegistry,
    private readonly shoppingCatalog: ShoppingCatalogService,
    private readonly businessService: BusinessService,
    private readonly memoryService: MemoryService,
    private readonly productDiscovery: ProductDiscoveryService,
    private readonly rateLimit: RateLimitService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly audit: AuditService,
    private readonly metrics: MetricsService
  ) {}

  /**
   * Slice 09 Owner Decision 2: "AI latency/error metrics" — wraps every
   * `LLMProvider.complete()` call site (sendMessage's main turn, memory
   * extraction, assessProduct, assessBusinessNeeds) with a duration
   * histogram + success/error counter, labeled by `operation` so each is
   * distinguishable in `GET /metrics`. Rethrows unchanged — every existing
   * call site's own try/catch still sees the same error it always did.
   */
  private async timedLlmComplete(operation: string, request: LlmCompletionRequest): Promise<LlmCompletionResult> {
    const start = process.hrtime.bigint();
    try {
      const result = await this.llm.complete(request);
      this.metrics.observeAiCall(operation, "success", Number(process.hrtime.bigint() - start) / 1e9);
      return result;
    } catch (err) {
      this.metrics.observeAiCall(operation, "error", Number(process.hrtime.bigint() - start) / 1e9);
      throw err;
    }
  }

  private async assertMembership(familyId: string, userId: string): Promise<void> {
    const membership = await this.familyMembers.findOne({ where: { familyId, userId } });
    if (!membership) throw new ForbiddenException("Not a member of this family");
  }

  private async getOwnConversation(userId: string, conversationId: string): Promise<AiConversation> {
    const conversation = await this.conversations.findOne({ where: { id: conversationId } });
    if (!conversation) throw new NotFoundException("Conversation not found");
    if (conversation.userId !== userId) throw new ForbiddenException("Not your conversation");
    return conversation;
  }

  async createConversation(userId: string, familyId: string): Promise<AiConversation> {
    await this.assertMembership(familyId, userId);
    return this.conversations.save(this.conversations.create({ familyId, userId }));
  }

  async listConversations(userId: string, familyId?: string): Promise<AiConversation[]> {
    return this.conversations.find({
      where: familyId ? { userId, familyId } : { userId },
      order: { updatedAt: "DESC" },
    });
  }

  /**
   * `pendingAction` (additive field, no existing field changed/removed) —
   * found live: without it, reloading a conversation page (or the initial
   * page load) that had a PROPOSED action from an earlier turn showed no
   * way to confirm/cancel it — the action existed in the DB but the client
   * had no way to know about it outside the single response that first
   * created it. The DB is the source of truth for "is there a pending
   * action," not client-side session state that a page refresh discards.
   */
  async getConversation(userId: string, id: string): Promise<AiConversation & { messages: AiMessage[]; pendingAction: AiAction | null }> {
    const conversation = await this.getOwnConversation(userId, id);
    const messages = await this.messages.find({ where: { conversationId: id }, order: { createdAt: "ASC" } });
    const pendingAction = await this.actions.findOne({ where: { conversationId: id, status: AiActionStatus.PROPOSED }, order: { createdAt: "DESC" } });
    return { ...conversation, messages, pendingAction };
  }

  /**
   * Family RBAC boundary (Slice 04 rule #6): JWT (already authenticated by
   * the controller's guard) → family/membership re-check here → context
   * builder (scoped to that family only) → LLM → structured response →
   * action validation (ToolRegistry.validate) → persisted as PROPOSED,
   * never executed here.
   */
  async sendMessage(
    userId: string,
    conversationId: string,
    content: string,
    ctx: RequestContext
  ): Promise<{ messages: AiMessage[]; action: AiAction | null; products?: PublicDiscoveredProduct[] }> {
    const conversation = await this.getOwnConversation(userId, conversationId);
    await this.assertMembership(conversation.familyId, userId);

    const limits = this.config.get("ai", { infer: true }).rateLimit;
    const rl = await this.rateLimit.checkAndIncrement(`ai-rate:${userId}`, limits.limit, limits.windowSeconds);
    if (!rl.allowed) throw new TooManyRequestsException(rl.retryAfterSeconds);

    const userMessage = await this.messages.save(this.messages.create({ conversationId, role: "user", content }));

    const history = await this.messages.find({
      where: { conversationId },
      order: { createdAt: "DESC" },
      take: MAX_HISTORY_MESSAGES,
    });
    const contextText = await this.contextBuilder.buildPromptText(conversation.familyId);

    const llmMessages: LlmMessage[] = [
      { role: "system", content: `${SYSTEM_PROMPT}\n\nCurrent family context:\n${contextText}` },
      ...history.reverse().map((m) => ({ role: m.role, content: m.content }) as LlmMessage),
    ];

    let result;
    try {
      result = await this.timedLlmComplete("sendMessage", { messages: llmMessages, tools: [...this.toolRegistry.list(), SEARCH_PRODUCTS_TOOL] });
    } catch {
      await this.recordMessageAudit(conversation.familyId, ctx, { ok: false });
      const fallback = await this.messages.save(
        this.messages.create({
          conversationId,
          role: "assistant",
          content: "Sorry, I couldn't reach the assistant right now. Please try again in a moment.",
        })
      );
      return { messages: [userMessage, fallback], action: null };
    }

    // Slice 04 rule #11: log usage metadata safely — token counts only,
    // never the prompt/response text (which may contain sensitive user data).
    await this.recordMessageAudit(conversation.familyId, ctx, { ok: true, tokensUsed: result.usage?.totalTokens ?? null, proposedTool: result.toolCall?.name ?? null });

    let response: { messages: AiMessage[]; action: AiAction | null; products?: PublicDiscoveredProduct[] };
    if (result.toolCall) {
      response = await this.handleToolCall(conversation, conversationId, userMessage, result.toolCall, userId);
    } else {
      const assistantMessage = await this.messages.save(
        this.messages.create({ conversationId, role: "assistant", content: result.content ?? "" })
      );
      response = { messages: [userMessage, assistantMessage], action: null };
    }

    // Best-effort, Slice 08 Owner Decision 1 — runs only after a successful
    // LLM turn (the catch branch above already returned), never blocks or
    // fails the conversation response itself. Shares the request's own
    // ai-rate budget rather than a second checkAndIncrement — this is one
    // logical "send message" action from the user's perspective, not two.
    await this.tryExtractMemory(userId, content);

    return response;
  }

  private async tryExtractMemory(userId: string, userContent: string): Promise<void> {
    try {
      const llmMessages: LlmMessage[] = [
        { role: "system", content: MEMORY_EXTRACTION_SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ];
      const result = await this.timedLlmComplete("memoryExtraction", { messages: llmMessages, tools: [REMEMBER_FACT_TOOL] });
      if (!result.toolCall || result.toolCall.name !== "remember_fact") return;

      const instance = plainToInstance(RememberFactDto, result.toolCall.arguments);
      const errors = await validate(instance, { whitelist: true, forbidNonWhitelisted: true });
      if (errors.length > 0) {
        this.logger.warn(`Memory extraction returned invalid arguments, discarding: ${errors.map((e) => Object.values(e.constraints ?? {}).join("; ")).join(" | ")}`);
        return;
      }

      await this.memoryService.recordEntry(userId, { category: instance.category, summary: instance.summary });
    } catch (err) {
      // Owner Decision 1: memory persistence is best-effort — a failure
      // here must never turn into a user-facing conversation error.
      this.logger.warn(`Memory extraction failed (conversation unaffected): ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async recordMessageAudit(familyId: string, ctx: RequestContext, metadata: Record<string, unknown>): Promise<void> {
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "AI_MESSAGE_SEND",
      resourceType: "ai_conversation",
      familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata,
    });
  }

  private async handleToolCall(
    conversation: AiConversation,
    conversationId: string,
    userMessage: AiMessage,
    toolCall: { name: string; arguments: Record<string, unknown> },
    userId: string
  ): Promise<{ messages: AiMessage[]; action: AiAction | null; products?: PublicDiscoveredProduct[] }> {
    if (toolCall.name === SEARCH_PRODUCTS_TOOL.name) {
      return this.handleSearchProductsTool(conversationId, userMessage, toolCall.arguments, userId);
    }

    const validation = await this.toolRegistry.validate(toolCall.name, toolCall.arguments);

    if (!validation.valid) {
      const assistantMessage = await this.messages.save(
        this.messages.create({
          conversationId,
          role: "assistant",
          content: "I tried to propose an action but the details didn't check out, so I haven't proposed anything. Could you rephrase your request?",
        })
      );
      return { messages: [userMessage, assistantMessage], action: null };
    }

    const title = this.toolRegistry.titleFor(toolCall.name, validation.payload);
    const action = await this.actions.save(
      this.actions.create({
        conversationId,
        familyId: conversation.familyId,
        userId: conversation.userId,
        actionType: toolCall.name,
        title,
        payload: validation.payload,
        status: AiActionStatus.PROPOSED,
      })
    );
    await this.toolCalls.save(this.toolCalls.create({ actionId: action.id, toolName: toolCall.name, rawArguments: toolCall.arguments }));

    const assistantMessage = await this.messages.save(
      this.messages.create({
        conversationId,
        role: "assistant",
        content: `Proposed: ${title}. Please review and confirm.`,
      })
    );
    return { messages: [userMessage, assistantMessage], action };
  }

  /**
   * Feature: ai-product-search (ARCHITECTURE.md Decision 1). Executes
   * INLINE, in the same turn — no `AiAction`/`AiToolCall` row, no queue,
   * because a search mutates nothing (never goes through
   * `ToolRegistry`/PROPOSED/CONFIRM). `products` is additive and
   * API-response-only: it is not persisted anywhere beyond the assistant's
   * plain-text message, so reloading the conversation later will show the
   * text but not re-render these product cards (documented limitation,
   * ARCHITECTURE.md "What this explicitly does NOT do").
   *
   * Feature: trending-keywords (ARCHITECTURE.md Decision 1). This is the
   * ONE call site that logs a real user search via
   * `ProductDiscoveryService.recordSearchQuery` — this is a user typing a
   * query into AI chat, unlike `getProductsForYou`'s internal
   * `searchCachedProducts` calls (which replay past memory entries, not a
   * fresh search).
   */
  private async handleSearchProductsTool(
    conversationId: string,
    userMessage: AiMessage,
    args: Record<string, unknown>,
    userId: string
  ): Promise<{ messages: AiMessage[]; action: null; products: PublicDiscoveredProduct[] }> {
    const query = typeof args.query === "string" ? args.query : "";
    const trimmedQuery = query.trim();
    const products = trimmedQuery.length > 0 ? await this.productDiscovery.searchCachedProducts(query, SEARCH_PRODUCTS_CHAT_LIMIT) : [];
    if (trimmedQuery.length > 0) {
      await this.productDiscovery.recordSearchQuery(trimmedQuery, userId);
    }
    const assistantContent =
      products.length > 0
        ? `Mình tìm thấy ${products.length} sản phẩm phù hợp với "${query}":`
        : `Mình chưa tìm thấy sản phẩm nào khớp với "${query}" trong danh sách hiện có.`;
    const assistantMessage = await this.messages.save(this.messages.create({ conversationId, role: "assistant", content: assistantContent }));
    return { messages: [userMessage, assistantMessage], action: null, products };
  }

  /**
   * Feature: ai-product-search (ARCHITECTURE.md Decision 3). No real
   * per-user purchase/browse history exists (Slice 08 explicitly excluded
   * connected-retailer accounts) — reuses already-built `ai_memory_entries`
   * (category='shopping') instead of inventing a fake personalization
   * signal. Self-only (no familyId — memory entries are per-user).
   * Empty is a valid, expected result: a user who never revealed a shopping
   * interest in AI chat gets `[]`, never a fabricated/padded list.
   */
  async getProductsForYou(userId: string): Promise<PublicDiscoveredProduct[]> {
    const { items } = await this.memoryService.list(userId, AiMemoryCategory.SHOPPING);
    if (items.length === 0) return [];

    const seen = new Set<string>();
    const results: PublicDiscoveredProduct[] = [];
    for (const entry of items) {
      const matches = await this.productDiscovery.searchCachedProducts(entry.summary, FOR_YOU_LIMIT);
      for (const product of matches) {
        if (seen.has(product.externalId)) continue;
        seen.add(product.externalId);
        results.push(product);
        if (results.length >= FOR_YOU_LIMIT) return results;
      }
    }
    return results;
  }

  async getAction(userId: string, id: string): Promise<AiAction> {
    const action = await this.actions.findOne({ where: { id } });
    if (!action) throw new NotFoundException("Action not found");
    if (action.userId !== userId) throw new ForbiddenException("Not your action");
    return action;
  }

  /**
   * Confirm only enqueues execution (IMPLEMENTATION_PLAN.md Slice 04: "ai
   * queue for asynchronous tool execution") — `AiActionsProcessor` performs
   * the actual mutation. `attempts: 1` is deliberate: see the processor's
   * own comment on why tool executions are not safe to retry automatically.
   */
  async confirmAction(userId: string, id: string, ctx: RequestContext): Promise<AiAction> {
    const action = await this.getAction(userId, id);
    await this.assertMembership(action.familyId, userId);
    if (action.status !== AiActionStatus.PROPOSED) {
      throw new BadRequestException(`Action is ${action.status}, not PROPOSED — cannot confirm`);
    }
    action.status = AiActionStatus.CONFIRMED;
    const saved = await this.actions.save(action);
    await this.actionsQueue.add("execute", { actionId: action.id }, { jobId: `ai-action-${action.id}`, attempts: 1, removeOnComplete: true, removeOnFail: 100 });
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "AI_ACTION_CONFIRM",
      resourceType: "ai_action",
      resourceId: action.id,
      familyId: action.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { actionType: action.actionType },
    });
    return saved;
  }

  async cancelAction(userId: string, id: string, ctx: RequestContext): Promise<AiAction> {
    const action = await this.getAction(userId, id);
    await this.assertMembership(action.familyId, userId);
    if (action.status !== AiActionStatus.PROPOSED) {
      throw new BadRequestException(`Action is ${action.status}, not PROPOSED — cannot cancel`);
    }
    action.status = AiActionStatus.CANCELLED;
    const saved = await this.actions.save(action);
    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "AI_ACTION_CANCEL",
      resourceType: "ai_action",
      resourceId: action.id,
      familyId: action.familyId,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { actionType: action.actionType },
    });
    return saved;
  }

  /**
   * C6 (OPEN_ISSUES.md, APPROVED): read-only, never mutates. Deliberately
   * rule-based, not an LLM call — Home-screen-frequency polling of a live
   * LLM would violate Slice 04 rule #11's cost-control requirement and no
   * canonical doc mandates suggestions be LLM-generated. See
   * docs/DECISIONS.md D11.
   */
  async getSuggestions(userId: string, familyId: string): Promise<Array<{ text: string }>> {
    await this.assertMembership(familyId, userId);
    const ctx = await this.contextBuilder.load(familyId);
    const suggestions: Array<{ text: string }> = [];

    if (ctx.tasks.length > 0) {
      suggestions.push({ text: `Bạn có ${ctx.tasks.length} việc chưa hoàn thành.` });
    }
    if (ctx.events.length > 0) {
      suggestions.push({ text: `Có ${ctx.events.length} sự kiện sắp diễn ra trong tuần này.` });
    }
    return suggestions;
  }

  /**
   * CHONAI_API_DB_CONTRACT.md §1: POST /ai/shopping/assess — a read-only AI
   * verdict about one product, {productId} -> {verdict}. Not part of the
   * conversation/tool-call/confirmation flow: the contract has no mutation
   * semantics for this endpoint (no action/payload fields), so there is
   * nothing to confirm — it behaves like `getSuggestions` (a direct AI
   * Gateway read), except it does call the real LLM (rule-based text would
   * not satisfy "AI verdict text"), reusing the same LLMProvider + cost
   * controls (rate limit, timeout, output cap) as sendMessage. Reuses
   * ShoppingCatalogService for product context — the AI Gateway never
   * queries the products table directly, same "no bypass" principle as
   * every other domain (Owner Decision 3).
   */
  async assessProduct(userId: string, productId: string): Promise<{ verdict: string }> {
    const product = await this.shoppingCatalog.getById(productId);

    const limits = this.config.get("ai", { infer: true }).rateLimit;
    const rl = await this.rateLimit.checkAndIncrement(`ai-rate:${userId}`, limits.limit, limits.windowSeconds);
    if (!rl.allowed) throw new TooManyRequestsException(rl.retryAfterSeconds);

    const llmMessages: LlmMessage[] = [
      {
        role: "system",
        content:
          "You are the CHỌNAI shopping assistant. Given one product's details, write a short (2-3 sentence) purchase-decision verdict. Reply in the same language as the product name where possible.",
      },
      {
        role: "user",
        content: `Product: ${product.name}\nBrand: ${product.brand ?? "unknown"}\nCategory: ${product.category ?? "unknown"}\nAI score: ${product.aiScore ?? "n/a"}/100\nDeal score: ${product.dealScore ?? "n/a"}/100`,
      },
    ];

    let result;
    try {
      result = await this.timedLlmComplete("assessProduct", { messages: llmMessages });
    } catch {
      throw new BadGatewayException("Could not reach the AI provider");
    }

    return { verdict: result.content ?? "" };
  }

  /**
   * CHONAI_API_DB_CONTRACT.md §3: POST /ai/business/advisor — {needs} ->
   * {recommendations, bundlePrice?}. Owner Decision 7: read/recommendation
   * only, no mutation, no ai_actions, no confirmation flow. Reuses
   * BusinessService for solution context (the AI Gateway never queries
   * business_solutions directly — same "no bypass" principle as Slice 06's
   * assessProduct). `ai_fit_score` remains the static seeded value on each
   * solution (Owner Decision 5 — no computed scoring); the LLM is
   * instructed to recommend from the existing catalog, never to invent or
   * override a score. `bundlePrice` is always null — bundle-pricing logic
   * is explicitly stubbed (Owner Decision 6), never computed here.
   */
  async assessBusinessNeeds(userId: string, needs: string): Promise<{ recommendations: string; bundlePrice: null }> {
    const { items: solutions } = await this.businessService.listSolutions({});

    const limits = this.config.get("ai", { infer: true }).rateLimit;
    const rl = await this.rateLimit.checkAndIncrement(`ai-rate:${userId}`, limits.limit, limits.windowSeconds);
    if (!rl.allowed) throw new TooManyRequestsException(rl.retryAfterSeconds);

    const catalogText = solutions
      .map((s) => `- ${s.name} (${s.vendor ?? "unknown vendor"}, ${s.category}${s.aiFitScore !== null ? `, fit score ${s.aiFitScore}/100` : ""})`)
      .join("\n");

    const llmMessages: LlmMessage[] = [
      {
        role: "system",
        content:
          "You are the CHỌNAI business advisor. Given a business's stated needs and a catalog of available software solutions, recommend 1-3 fitting solutions from the catalog by name, in 2-4 sentences. Only recommend solutions listed in the catalog below — never invent a vendor or a numeric score of your own.",
      },
      { role: "user", content: `Business needs: ${needs}\n\nAvailable solutions:\n${catalogText || "(none seeded)"}` },
    ];

    let result;
    try {
      result = await this.timedLlmComplete("assessBusinessNeeds", { messages: llmMessages });
    } catch {
      throw new BadGatewayException("Could not reach the AI provider");
    }

    return { recommendations: result.content ?? "", bundlePrice: null };
  }
}
