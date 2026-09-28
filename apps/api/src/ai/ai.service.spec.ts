import { BadGatewayException, BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { AiService } from "./ai.service";
import { AiActionStatus } from "../database/entities/ai-action.entity";
import { RequestContext } from "../common/request-context";
import { TooManyRequestsException } from "../common/exceptions/too-many-requests.exception";

/**
 * Unit tests for AiService — the LLMProvider is fully mocked (Slice 04 rule
 * #10: "Do not make the unit test suite dependent on live OpenAI calls").
 * Live-provider verification lives in a separate smoke test that requires
 * OPENAI_API_KEY.
 */
describe("AiService", () => {
  let conversations: any;
  let messages: any;
  let actions: any;
  let toolCalls: any;
  let familyMembers: any;
  let actionsQueue: any;
  let llm: any;
  let contextBuilder: any;
  let toolRegistry: any;
  let shoppingCatalog: any;
  let businessService: any;
  let memoryService: any;
  let productDiscovery: any;
  let rateLimit: any;
  let config: any;
  let audit: any;
  let metrics: any;
  let service: AiService;

  const ctx: RequestContext = { userId: "u-1", requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    conversations = {
      save: jest.fn(async (x) => ({ id: "conv-1", ...x })),
      create: jest.fn((x) => x),
      find: jest.fn(async () => []),
      findOne: jest.fn(async () => ({ id: "conv-1", familyId: "fam-1", userId: "u-1" })),
    };
    messages = {
      save: jest.fn(async (x) => ({ id: `msg-${Math.random()}`, createdAt: new Date(), ...x })),
      create: jest.fn((x) => x),
      find: jest.fn(async () => []),
    };
    actions = {
      save: jest.fn(async (x) => ({ id: "action-1", ...x })),
      create: jest.fn((x) => x),
      findOne: jest.fn(async () => ({ id: "action-1", userId: "u-1", familyId: "fam-1", status: AiActionStatus.PROPOSED, actionType: "create_task" })),
    };
    toolCalls = { save: jest.fn(), create: jest.fn((x) => x) };
    familyMembers = { findOne: jest.fn(async () => ({ id: "m-1", familyId: "fam-1", userId: "u-1", role: "MEMBER" })) };
    actionsQueue = { add: jest.fn() };
    llm = { complete: jest.fn() };
    contextBuilder = { buildPromptText: jest.fn(async () => "Family: Test\n\nOpen tasks: none"), load: jest.fn(async () => ({ tasks: [], events: [], checklists: [], shoppingLists: [] })) };
    toolRegistry = { list: jest.fn(() => []), validate: jest.fn(), titleFor: jest.fn(() => "Create task: X"), execute: jest.fn() };
    shoppingCatalog = { getById: jest.fn(async () => ({ id: "p-1", name: "Test Product", brand: "Acme", category: "electronics", aiScore: 80, dealScore: 90 })) };
    businessService = { listSolutions: jest.fn(async () => ({ items: [{ id: "s-1", name: "MISA AMIS", vendor: "MISA", category: "accounting", aiFitScore: 90 }] })) };
    memoryService = {
      recordEntry: jest.fn(async (userId: string, data: unknown) => ({ id: "mem-1", userId, ...(data as object) })),
      list: jest.fn(async () => ({ items: [] })),
    };
    productDiscovery = { searchCachedProducts: jest.fn(async () => []), recordSearchQuery: jest.fn(async () => undefined) };
    rateLimit = { checkAndIncrement: jest.fn(async () => ({ allowed: true, remaining: 10, retryAfterSeconds: 0 })) };
    config = { get: jest.fn(() => ({ rateLimit: { limit: 20, windowSeconds: 3600 } })) };
    audit = { record: jest.fn() };
    metrics = { observeAiCall: jest.fn() };

    service = new AiService(
      conversations,
      messages,
      actions,
      toolCalls,
      familyMembers,
      actionsQueue,
      llm,
      contextBuilder,
      toolRegistry,
      shoppingCatalog,
      businessService,
      memoryService,
      productDiscovery,
      rateLimit,
      config,
      audit,
      metrics
    );
  });

  describe("createConversation", () => {
    it("rejects a non-member", async () => {
      familyMembers.findOne.mockResolvedValueOnce(null);
      await expect(service.createConversation("u-1", "fam-1")).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("creates a conversation for a member", async () => {
      const conv = await service.createConversation("u-1", "fam-1");
      expect(conv.id).toBe("conv-1");
    });
  });

  describe("getConversation", () => {
    /**
     * Regression test for a real bug caught live (SLICE_04_IMPLEMENTATION_REPORT.md):
     * reloading a conversation page (or the initial page load) after a
     * PROPOSED action had already been created in an earlier turn showed no
     * way to confirm/cancel it, because the client only ever learned about
     * an action from the single sendMessage response that created it —
     * discarded on any page refresh. getConversation must surface it.
     */
    it("includes the conversation's pending PROPOSED action, if any", async () => {
      actions.findOne.mockResolvedValueOnce({ id: "action-1", status: AiActionStatus.PROPOSED, actionType: "create_task" });
      const result = await service.getConversation("u-1", "conv-1");
      expect(result.pendingAction).toEqual(expect.objectContaining({ id: "action-1", status: AiActionStatus.PROPOSED }));
      expect(actions.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: { conversationId: "conv-1", status: AiActionStatus.PROPOSED } })
      );
    });

    it("pendingAction is null when nothing is proposed", async () => {
      actions.findOne.mockResolvedValueOnce(null);
      const result = await service.getConversation("u-1", "conv-1");
      expect(result.pendingAction).toBeNull();
    });
  });

  describe("sendMessage", () => {
    it("rejects sending to someone else's conversation", async () => {
      conversations.findOne.mockResolvedValueOnce({ id: "conv-1", familyId: "fam-1", userId: "someone-else" });
      await expect(service.sendMessage("u-1", "conv-1", "hi", ctx)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("throws NotFoundException for a nonexistent conversation", async () => {
      conversations.findOne.mockResolvedValueOnce(null);
      await expect(service.sendMessage("u-1", "missing", "hi", ctx)).rejects.toBeInstanceOf(NotFoundException);
    });

    it("enforces the AI-specific rate limit before calling the LLM", async () => {
      rateLimit.checkAndIncrement.mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfterSeconds: 30 });
      await expect(service.sendMessage("u-1", "conv-1", "hi", ctx)).rejects.toThrow();
      expect(llm.complete).not.toHaveBeenCalled();
    });

    it("persists a plain assistant reply when the LLM returns text (no tool call)", async () => {
      llm.complete.mockResolvedValue({ content: "Xin chào!", toolCall: null, usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 } });
      const result = await service.sendMessage("u-1", "conv-1", "hi", ctx);
      expect(result.action).toBeNull();
      expect(result.messages.some((m) => m.role === "assistant" && m.content === "Xin chào!")).toBe(true);
    });

    it("degrades gracefully with a safe fallback message when the LLM provider throws", async () => {
      llm.complete.mockRejectedValue(new Error("LLM_PROVIDER_ERROR"));
      const result = await service.sendMessage("u-1", "conv-1", "hi", ctx);
      expect(result.action).toBeNull();
      expect(result.messages[1].content).toMatch(/couldn't reach the assistant/i);
    });

    it("never logs the raw prompt/response text in the audit metadata — token counts only", async () => {
      llm.complete.mockResolvedValue({ content: "some reply text", toolCall: null, usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 } });
      await service.sendMessage("u-1", "conv-1", "hi", ctx);
      const call = audit.record.mock.calls.find((c: any[]) => c[0].action === "AI_MESSAGE_SEND");
      expect(call[0].metadata).toEqual({ ok: true, tokensUsed: 15, proposedTool: null });
      expect(JSON.stringify(call[0].metadata)).not.toContain("some reply text");
    });

    it("creates a PROPOSED ai_action when the LLM proposes a valid tool call, and never executes it", async () => {
      llm.complete.mockResolvedValue({ content: null, toolCall: { name: "create_task", arguments: { title: "Mua sữa" } }, usage: null });
      toolRegistry.validate.mockResolvedValue({ valid: true, payload: { title: "Mua sữa" }, errors: [] });

      const result = await service.sendMessage("u-1", "conv-1", "add a task", ctx);
      expect(result.action).not.toBeNull();
      expect(actions.save).toHaveBeenCalledWith(expect.objectContaining({ status: AiActionStatus.PROPOSED }));
      expect(toolRegistry.execute).not.toHaveBeenCalled();
    });

    it("does not create an action when the proposed tool call fails validation", async () => {
      llm.complete.mockResolvedValue({ content: null, toolCall: { name: "create_task", arguments: {} }, usage: null });
      toolRegistry.validate.mockResolvedValue({ valid: false, payload: {}, errors: ["title required"] });

      const result = await service.sendMessage("u-1", "conv-1", "add a task", ctx);
      expect(result.action).toBeNull();
      expect(actions.save).not.toHaveBeenCalled();
    });

    /**
     * Feature: ai-product-search (ARCHITECTURE.md Decision 1) — search_products
     * executes INLINE, in the same turn, never through ToolRegistry's
     * PROPOSED/CONFIRM flow (it mutates nothing).
     */
    describe("search_products tool (ai-product-search)", () => {
      it("passes SEARCH_PRODUCTS_TOOL to the LLM alongside the registry's own tools", async () => {
        llm.complete.mockResolvedValue({ content: "ok", toolCall: null, usage: null });
        toolRegistry.list.mockReturnValue([{ name: "create_task", description: "x", parameters: {} }]);

        await service.sendMessage("u-1", "conv-1", "hi", ctx);

        const mainCallArgs = llm.complete.mock.calls[0][0];
        expect(mainCallArgs.tools.map((t: any) => t.name)).toEqual(["create_task", "search_products"]);
      });

      it("executes search_products inline — no ai_action/ai_tool_call row, never goes through ToolRegistry.validate", async () => {
        llm.complete.mockResolvedValueOnce({ content: null, toolCall: { name: "search_products", arguments: { query: "iphone" } }, usage: null });
        productDiscovery.searchCachedProducts.mockResolvedValueOnce([
          { externalId: "p-1::lazada", name: "iPhone 15", imageUrl: "i", price: "20000000.00", currency: "VND", affiliateUrl: "u" },
        ]);

        const result = await service.sendMessage("u-1", "conv-1", "tìm iphone", ctx);

        expect(productDiscovery.searchCachedProducts).toHaveBeenCalledWith("iphone", 8);
        expect(result.action).toBeNull();
        expect(result.products).toEqual([expect.objectContaining({ externalId: "p-1::lazada" })]);
        expect(actions.save).not.toHaveBeenCalled();
        expect(toolCalls.save).not.toHaveBeenCalled();
        expect(toolRegistry.validate).not.toHaveBeenCalled();
        expect(result.messages.some((m: any) => m.role === "assistant" && /Mình tìm thấy 1 sản phẩm/.test(m.content))).toBe(true);
      });

      it("replies with a not-found message and an empty products array when nothing matches", async () => {
        llm.complete.mockResolvedValueOnce({ content: null, toolCall: { name: "search_products", arguments: { query: "khong ton tai" } }, usage: null });
        productDiscovery.searchCachedProducts.mockResolvedValueOnce([]);

        const result = await service.sendMessage("u-1", "conv-1", "tìm khong ton tai", ctx);

        expect(result.products).toEqual([]);
        expect(result.messages.some((m: any) => m.role === "assistant" && /chưa tìm thấy sản phẩm nào/.test(m.content))).toBe(true);
      });

      /**
       * Feature: trending-keywords (ARCHITECTURE.md Decision 1). This is
       * the ONE call site that should log a real user search — a fresh
       * query the user just typed into AI chat, unlike
       * `getProductsForYou`'s internal replay of past memory entries.
       */
      it("logs the real search via recordSearchQuery, with the calling user's id", async () => {
        llm.complete.mockResolvedValueOnce({ content: null, toolCall: { name: "search_products", arguments: { query: "tủ lạnh thông minh" } }, usage: null });

        await service.sendMessage("u-1", "conv-1", "tìm tủ lạnh thông minh", ctx);

        expect(productDiscovery.recordSearchQuery).toHaveBeenCalledWith("tủ lạnh thông minh", "u-1");
      });

      it("does not log a search query when the query is blank", async () => {
        llm.complete.mockResolvedValueOnce({ content: null, toolCall: { name: "search_products", arguments: { query: "   " } }, usage: null });

        await service.sendMessage("u-1", "conv-1", "hi", ctx);

        expect(productDiscovery.recordSearchQuery).not.toHaveBeenCalled();
      });
    });
  });

  describe("confirmAction / cancelAction", () => {
    it("confirm enqueues execution with attempts:1 and does not execute inline", async () => {
      const result = await service.confirmAction("u-1", "action-1", ctx);
      expect(result.status).toBe(AiActionStatus.CONFIRMED);
      expect(actionsQueue.add).toHaveBeenCalledWith("execute", { actionId: "action-1" }, expect.objectContaining({ attempts: 1 }));
      expect(toolRegistry.execute).not.toHaveBeenCalled();
    });

    it("confirm rejects an action that is not PROPOSED", async () => {
      actions.findOne.mockResolvedValueOnce({ id: "action-1", userId: "u-1", familyId: "fam-1", status: AiActionStatus.COMPLETED });
      await expect(service.confirmAction("u-1", "action-1", ctx)).rejects.toBeInstanceOf(BadRequestException);
    });

    it("confirm rejects another user's action", async () => {
      actions.findOne.mockResolvedValueOnce({ id: "action-1", userId: "someone-else", familyId: "fam-1", status: AiActionStatus.PROPOSED });
      await expect(service.confirmAction("u-1", "action-1", ctx)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("cancel transitions PROPOSED -> CANCELLED and writes an audit row", async () => {
      const result = await service.cancelAction("u-1", "action-1", ctx);
      expect(result.status).toBe(AiActionStatus.CANCELLED);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "AI_ACTION_CANCEL", resourceId: "action-1" }));
    });

    it("cancel rejects an action that is not PROPOSED", async () => {
      actions.findOne.mockResolvedValueOnce({ id: "action-1", userId: "u-1", familyId: "fam-1", status: AiActionStatus.EXECUTING });
      await expect(service.cancelAction("u-1", "action-1", ctx)).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("getSuggestions", () => {
    it("is read-only and never calls the LLM (cost control)", async () => {
      contextBuilder.load.mockResolvedValue({ tasks: [{ id: "t-1" }, { id: "t-2" }], events: [{ id: "e-1" }], checklists: [], shoppingLists: [] });
      const suggestions = await service.getSuggestions("u-1", "fam-1");
      expect(llm.complete).not.toHaveBeenCalled();
      expect(suggestions).toEqual([{ text: "Bạn có 2 việc chưa hoàn thành." }, { text: "Có 1 sự kiện sắp diễn ra trong tuần này." }]);
    });

    it("rejects a non-member", async () => {
      familyMembers.findOne.mockResolvedValueOnce(null);
      await expect(service.getSuggestions("u-1", "fam-1")).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe("assessProduct", () => {
    it("reuses ShoppingCatalogService for product context, then calls the real LLM (verdict text, not rule-based)", async () => {
      llm.complete.mockResolvedValueOnce({ content: "This is a good deal for the price.", toolCall: null, usage: null });
      const result = await service.assessProduct("u-1", "p-1");
      expect(shoppingCatalog.getById).toHaveBeenCalledWith("p-1");
      expect(llm.complete).toHaveBeenCalled();
      expect(result).toEqual({ verdict: "This is a good deal for the price." });
    });

    it("404s via ShoppingCatalogService if the product doesn't exist — the AI Gateway never queries products directly", async () => {
      shoppingCatalog.getById.mockRejectedValueOnce(new NotFoundException("Product not found"));
      await expect(service.assessProduct("u-1", "missing")).rejects.toBeInstanceOf(NotFoundException);
      expect(llm.complete).not.toHaveBeenCalled();
    });

    it("surfaces a 502 BadGatewayException when the LLM provider fails, per the documented contract", async () => {
      llm.complete.mockRejectedValueOnce(new Error("LLM_PROVIDER_ERROR"));
      await expect(service.assessProduct("u-1", "p-1")).rejects.toBeInstanceOf(BadGatewayException);
    });

    it("is rate-limited via the same ai-rate bucket as sendMessage (cost control)", async () => {
      rateLimit.checkAndIncrement.mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfterSeconds: 30 });
      await expect(service.assessProduct("u-1", "p-1")).rejects.toBeInstanceOf(TooManyRequestsException);
      expect(llm.complete).not.toHaveBeenCalled();
    });
  });

  describe("assessBusinessNeeds", () => {
    it("reuses BusinessService for solution context, then calls the real LLM, and bundlePrice is always null (uncomputed)", async () => {
      llm.complete.mockResolvedValueOnce({ content: "MISA AMIS looks like a good fit.", toolCall: null, usage: null });
      const result = await service.assessBusinessNeeds("u-1", "accounting for a small business");
      expect(businessService.listSolutions).toHaveBeenCalledWith({});
      expect(llm.complete).toHaveBeenCalled();
      expect(result).toEqual({ recommendations: "MISA AMIS looks like a good fit.", bundlePrice: null });
    });

    it("never mutates the DB and creates no ai_action — read/recommendation only", async () => {
      llm.complete.mockResolvedValueOnce({ content: "Recommendation text.", toolCall: null, usage: null });
      await service.assessBusinessNeeds("u-1", "hr software");
      expect(actions.save).not.toHaveBeenCalled();
      expect(conversations.save).not.toHaveBeenCalled();
    });

    it("surfaces a 502 BadGatewayException when the LLM provider fails", async () => {
      llm.complete.mockRejectedValueOnce(new Error("LLM_PROVIDER_ERROR"));
      await expect(service.assessBusinessNeeds("u-1", "accounting")).rejects.toBeInstanceOf(BadGatewayException);
    });

    it("is rate-limited via the same ai-rate bucket as other AI Gateway calls (cost control)", async () => {
      rateLimit.checkAndIncrement.mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfterSeconds: 30 });
      await expect(service.assessBusinessNeeds("u-1", "accounting")).rejects.toBeInstanceOf(TooManyRequestsException);
      expect(llm.complete).not.toHaveBeenCalled();
    });
  });

  /**
   * Slice 08 Owner Decision 1: AI Gateway -> LLM -> structured memory
   * candidate -> backend validation -> MemoryService -> ai_memory_entries.
   * The extraction call is the SECOND `llm.complete` invocation inside one
   * `sendMessage` turn — tests below chain `mockResolvedValueOnce` calls to
   * distinguish the main-turn response from the extraction response.
   */
  describe("memory extraction (Slice 08)", () => {
    it("persists a validated memory entry via MemoryService when the extraction call proposes remember_fact", async () => {
      llm.complete
        .mockResolvedValueOnce({ content: "Đã ghi nhận!", toolCall: null, usage: null }) // main turn
        .mockResolvedValueOnce({ content: null, toolCall: { name: "remember_fact", arguments: { category: "shopping", summary: "Prefers Samsung TVs under 20 million VND" } }, usage: null }); // extraction

      await service.sendMessage("u-1", "conv-1", "Tôi thích TV Samsung dưới 20 triệu", ctx);

      expect(llm.complete).toHaveBeenCalledTimes(2);
      expect(memoryService.recordEntry).toHaveBeenCalledWith("u-1", { category: "shopping", summary: "Prefers Samsung TVs under 20 million VND" });
    });

    it("discards an invalid remember_fact payload without calling MemoryService — backend validation, not the LLM, is the boundary", async () => {
      llm.complete
        .mockResolvedValueOnce({ content: "ok", toolCall: null, usage: null })
        .mockResolvedValueOnce({ content: null, toolCall: { name: "remember_fact", arguments: { category: "not-a-real-category", summary: "" } }, usage: null });

      await service.sendMessage("u-1", "conv-1", "hi", ctx);

      expect(memoryService.recordEntry).not.toHaveBeenCalled();
    });

    it("does not call MemoryService when the extraction call proposes no tool (nothing worth remembering)", async () => {
      llm.complete
        .mockResolvedValueOnce({ content: "ok", toolCall: null, usage: null })
        .mockResolvedValueOnce({ content: null, toolCall: null, usage: null });

      await service.sendMessage("u-1", "conv-1", "what's the weather", ctx);

      expect(memoryService.recordEntry).not.toHaveBeenCalled();
    });

    it("never fails the conversation when the extraction LLM call itself throws — best-effort, per Owner Decision 1", async () => {
      llm.complete
        .mockResolvedValueOnce({ content: "Đã ghi nhận!", toolCall: null, usage: null })
        .mockRejectedValueOnce(new Error("LLM_PROVIDER_ERROR"));

      const result = await service.sendMessage("u-1", "conv-1", "hi", ctx);

      expect(result.messages.some((m) => m.role === "assistant" && m.content === "Đã ghi nhận!")).toBe(true);
      expect(memoryService.recordEntry).not.toHaveBeenCalled();
    });

    it("never fails the conversation when MemoryService.recordEntry itself throws — best-effort, per Owner Decision 1", async () => {
      llm.complete
        .mockResolvedValueOnce({ content: "Đã ghi nhận!", toolCall: null, usage: null })
        .mockResolvedValueOnce({ content: null, toolCall: { name: "remember_fact", arguments: { category: "shopping", summary: "Likes discounts" } }, usage: null });
      memoryService.recordEntry.mockRejectedValueOnce(new Error("DB_UNAVAILABLE"));

      const result = await service.sendMessage("u-1", "conv-1", "hi", ctx);

      expect(result.messages.some((m) => m.role === "assistant" && m.content === "Đã ghi nhận!")).toBe(true);
    });

    it("does not run the extraction step at all when the main LLM call itself fails (the fallback-message branch returns early)", async () => {
      llm.complete.mockRejectedValueOnce(new Error("LLM_PROVIDER_ERROR"));

      await service.sendMessage("u-1", "conv-1", "hi", ctx);

      expect(llm.complete).toHaveBeenCalledTimes(1);
      expect(memoryService.recordEntry).not.toHaveBeenCalled();
    });
  });

  /**
   * Feature: ai-product-search (ARCHITECTURE.md Decision 3) —
   * GET /ai/products/for-you. No real per-user purchase history exists, so
   * this derives from the user's own ai_memory_entries (category='shopping').
   * Empty is a valid, expected result — never fabricated/padded.
   */
  describe("getProductsForYou", () => {
    it("returns [] without ever calling searchCachedProducts when the user has no shopping memory entries", async () => {
      memoryService.list.mockResolvedValueOnce({ items: [] });
      const result = await service.getProductsForYou("u-1");
      expect(result).toEqual([]);
      expect(productDiscovery.searchCachedProducts).not.toHaveBeenCalled();
    });

    it("reads only category='shopping' memory entries for the calling user, self-only", async () => {
      memoryService.list.mockResolvedValueOnce({ items: [] });
      await service.getProductsForYou("u-1");
      expect(memoryService.list).toHaveBeenCalledWith("u-1", "shopping");
    });

    /**
     * Feature: trending-keywords (ARCHITECTURE.md Decision 1). Explicit
     * negative test — replaying a memory entry is NOT a fresh user search,
     * so it must never log to product_search_queries (would double-count
     * and pollute the trending signal).
     */
    it("never calls recordSearchQuery — replaying memory entries is not a fresh user search", async () => {
      memoryService.list.mockResolvedValueOnce({
        items: [{ id: "m-1", userId: "u-1", category: "shopping", summary: "Prefers Samsung TVs", createdAt: new Date() }],
      });
      productDiscovery.searchCachedProducts.mockResolvedValueOnce([]);
      await service.getProductsForYou("u-1");
      expect(productDiscovery.recordSearchQuery).not.toHaveBeenCalled();
    });

    it("matches each memory entry's summary against the cache and unions the results", async () => {
      memoryService.list.mockResolvedValueOnce({
        items: [
          { id: "m-1", userId: "u-1", category: "shopping", summary: "Prefers Samsung TVs", createdAt: new Date() },
          { id: "m-2", userId: "u-1", category: "shopping", summary: "Interested in air purifiers", createdAt: new Date() },
        ],
      });
      productDiscovery.searchCachedProducts
        .mockResolvedValueOnce([{ externalId: "p-1::lazada", name: "Samsung TV 55in", imageUrl: "i", price: "10000000.00", currency: "VND", affiliateUrl: "u1" }])
        .mockResolvedValueOnce([{ externalId: "p-2::lazada", name: "May loc khong khi", imageUrl: "i", price: "3000000.00", currency: "VND", affiliateUrl: "u2" }]);

      const result = await service.getProductsForYou("u-1");

      expect(result.map((p) => p.externalId)).toEqual(["p-1::lazada", "p-2::lazada"]);
    });

    it("de-duplicates by externalId across multiple matching memory entries", async () => {
      memoryService.list.mockResolvedValueOnce({
        items: [
          { id: "m-1", userId: "u-1", category: "shopping", summary: "Likes iPhone", createdAt: new Date() },
          { id: "m-2", userId: "u-1", category: "shopping", summary: "Also mentioned iPhone again", createdAt: new Date() },
        ],
      });
      const sameProduct = { externalId: "p-1::lazada", name: "iPhone 15", imageUrl: "i", price: "20000000.00", currency: "VND", affiliateUrl: "u1" };
      productDiscovery.searchCachedProducts.mockResolvedValueOnce([sameProduct]).mockResolvedValueOnce([sameProduct]);

      const result = await service.getProductsForYou("u-1");

      expect(result).toEqual([sameProduct]);
    });
  });
});
