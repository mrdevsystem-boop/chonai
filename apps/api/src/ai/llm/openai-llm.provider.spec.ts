const mockCreate = jest.fn();

jest.mock("openai", () => {
  return jest.fn().mockImplementation(() => ({
    chat: { completions: { create: mockCreate } },
  }));
});

import { OpenAiLlmProvider } from "./openai-llm.provider";

describe("OpenAiLlmProvider", () => {
  let config: any;
  let provider: OpenAiLlmProvider;

  beforeEach(() => {
    mockCreate.mockReset();
    config = {
      get: jest.fn(() => ({
        provider: "openai",
        model: "gpt-4o-mini",
        apiKey: "sk-test",
        baseUrl: null,
        timeoutMs: 30000,
        maxOutputTokens: 1000,
        rateLimit: { limit: 20, windowSeconds: 3600 },
      })),
    };
    provider = new OpenAiLlmProvider(config);
  });

  it("returns plain content when the model replies with text (no tool call)", async () => {
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: "Xin chào!", tool_calls: undefined } }],
      usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 },
    });

    const result = await provider.complete({ messages: [{ role: "user", content: "hi" }] });
    expect(result.content).toBe("Xin chào!");
    expect(result.toolCall).toBeNull();
    expect(result.usage).toEqual({ promptTokens: 12, completionTokens: 4, totalTokens: 16 });
  });

  it("parses a function tool call into a provider-agnostic LlmToolCall", async () => {
    mockCreate.mockResolvedValue({
      choices: [
        {
          message: {
            content: null,
            tool_calls: [{ type: "function", function: { name: "create_task", arguments: '{"title":"Mua sữa"}' } }],
          },
        },
      ],
      usage: null,
    });

    const result = await provider.complete({ messages: [{ role: "user", content: "add a task" }] });
    expect(result.content).toBeNull();
    expect(result.toolCall).toEqual({ name: "create_task", arguments: { title: "Mua sữa" } });
  });

  it("falls back to empty arguments if the model returns malformed JSON", async () => {
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: null, tool_calls: [{ type: "function", function: { name: "create_task", arguments: "{not json" } }] } }],
      usage: null,
    });
    const result = await provider.complete({ messages: [{ role: "user", content: "x" }] });
    expect(result.toolCall).toEqual({ name: "create_task", arguments: {} });
  });

  it("wraps a provider error into a generic error, never leaking the raw error to callers", async () => {
    mockCreate.mockRejectedValue(new Error("Incorrect API key provided: sk-***. You can find your API key at..."));
    await expect(provider.complete({ messages: [{ role: "user", content: "x" }] })).rejects.toThrow("LLM_PROVIDER_ERROR");
  });

  it("passes tool definitions through as OpenAI function-tool shapes", async () => {
    mockCreate.mockResolvedValue({ choices: [{ message: { content: "ok" } }], usage: null });
    await provider.complete({
      messages: [{ role: "user", content: "x" }],
      tools: [{ name: "create_task", description: "d", parameters: { type: "object", properties: {} } }],
    });
    const callArgs = mockCreate.mock.calls[0][0];
    expect(callArgs.tools).toEqual([{ type: "function", function: { name: "create_task", description: "d", parameters: { type: "object", properties: {} } } }]);
    expect(callArgs.max_tokens).toBe(1000);
    expect(callArgs.model).toBe("gpt-4o-mini");
  });
});
