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
  let rateLimit: any;
  let config: any;
  let audit: any;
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
    rateLimit = { checkAndIncrement: jest.fn(async () => ({ allowed: true, remaining: 10, retryAfterSeconds: 0 })) };
    config = { get: jest.fn(() => ({ rateLimit: { limit: 20, windowSeconds: 3600 } })) };
    audit = { record: jest.fn() };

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
      rateLimit,
      config,
      audit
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
      expect(suggestions).toEqual([{ text: "You have 2 open tasks." }, { text: "1 event coming up this week." }]);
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
});
