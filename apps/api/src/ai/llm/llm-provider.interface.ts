/**
 * Provider-agnostic contract for calling an LLM (FINAL_AI_CODING_HANDOFF.md
 * §24: `Client → Backend → AI Gateway → LLM Provider`). AiService and every
 * other piece of AI Gateway business logic depend ONLY on this interface —
 * never on the OpenAI SDK directly (user's Slice 04 rule #4: "Do NOT couple
 * business logic directly to OpenAI SDK calls... must allow another
 * provider to be added later without rewriting AI business logic").
 */
export const LLM_PROVIDER = "LLM_PROVIDER";

export type LlmMessageRole = "system" | "user" | "assistant" | "tool";

export interface LlmMessage {
  role: LlmMessageRole;
  content: string;
}

/** A tool the LLM may choose to call, described as a JSON-Schema function — provider-agnostic. */
export interface LlmToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LlmToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

export interface LlmUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface LlmCompletionRequest {
  messages: LlmMessage[];
  tools?: LlmToolDefinition[];
}

/** Exactly one of `content` / `toolCall` is set — an assistant turn is either a reply or a proposed action, never both. */
export interface LlmCompletionResult {
  content: string | null;
  toolCall: LlmToolCall | null;
  usage: LlmUsage | null;
}

export interface LLMProvider {
  complete(request: LlmCompletionRequest): Promise<LlmCompletionResult>;
}
