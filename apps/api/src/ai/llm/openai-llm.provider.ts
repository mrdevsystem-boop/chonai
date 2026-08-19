import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import OpenAI from "openai";
import { AppConfig } from "../../config/configuration";
import { LLMProvider, LlmCompletionRequest, LlmCompletionResult, LlmMessage } from "./llm-provider.interface";

/**
 * First (and, per Slice 04's approved decision, only) LLMProvider
 * implementation, using the official `openai` SDK against the Chat
 * Completions API — deliberately not the newer Responses API, since Chat
 * Completions is the shape every OpenAI-compatible endpoint (the SDK's
 * `baseURL` override) also speaks, keeping this provider usable against
 * more than just api.openai.com without code changes (see docs/DECISIONS.md D11).
 *
 * `AiService` and everything above this file only ever sees the
 * `LLMProvider` interface — no OpenAI-specific types leak upward.
 */
@Injectable()
export class OpenAiLlmProvider implements LLMProvider {
  private readonly logger = new Logger(OpenAiLlmProvider.name);
  private readonly client: OpenAI;
  private readonly model: string;
  private readonly maxOutputTokens: number;
  private readonly timeoutMs: number;

  constructor(config: ConfigService<AppConfig, true>) {
    const ai = config.get("ai", { infer: true });
    this.model = ai.model;
    this.maxOutputTokens = ai.maxOutputTokens;
    this.timeoutMs = ai.timeoutMs;
    this.client = new OpenAI({
      apiKey: ai.apiKey,
      baseURL: ai.baseUrl ?? undefined,
      timeout: ai.timeoutMs,
      maxRetries: 1, // cost control (Slice 04 rule #11) — no unbounded retry loop
    });
  }

  async complete(request: LlmCompletionRequest): Promise<LlmCompletionResult> {
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = request.messages.map((m) => this.toOpenAiMessage(m));
    const tools: OpenAI.Chat.ChatCompletionTool[] | undefined = request.tools?.map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.parameters },
    }));

    let response: OpenAI.Chat.ChatCompletion;
    try {
      response = await this.client.chat.completions.create(
        {
          model: this.model,
          messages,
          tools,
          max_tokens: this.maxOutputTokens,
        },
        { timeout: this.timeoutMs }
      );
    } catch (err) {
      // Never leak provider internals (raw error, headers, etc.) to callers —
      // Slice 04 rule #9. AiService maps this to a generic user-facing error.
      this.logger.error(`OpenAI completion request failed: ${err instanceof Error ? err.message : String(err)}`);
      throw new Error("LLM_PROVIDER_ERROR");
    }

    const choice = response.choices[0];
    const toolCall = choice?.message?.tool_calls?.[0];

    return {
      content: toolCall ? null : (choice?.message?.content ?? null),
      toolCall:
        toolCall && toolCall.type === "function"
          ? { name: toolCall.function.name, arguments: this.parseArguments(toolCall.function.arguments) }
          : null,
      usage: response.usage
        ? {
            promptTokens: response.usage.prompt_tokens,
            completionTokens: response.usage.completion_tokens,
            totalTokens: response.usage.total_tokens,
          }
        : null,
    };
  }

  private toOpenAiMessage(m: LlmMessage): OpenAI.Chat.ChatCompletionMessageParam {
    if (m.role === "tool") {
      // Not used by this Gateway's current flow (tool results are summarized
      // back in as plain assistant/system context, not the tool-role
      // message type) — included only so LlmMessageRole stays exhaustive.
      return { role: "user", content: m.content };
    }
    return { role: m.role, content: m.content };
  }

  private parseArguments(raw: string): Record<string, unknown> {
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === "object" && parsed !== null ? parsed : {};
    } catch {
      return {};
    }
  }
}
