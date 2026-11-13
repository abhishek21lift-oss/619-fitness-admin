import { ApiError } from "../common/api-error.js";
import type { Env } from "../config/env.js";
import type {
  AiBriefingContext,
  AiDraftContext,
  AiProvider,
  AiProviderChunk,
  AiProviderInput,
  AiProviderResult
} from "./ai.types.js";

function unavailable() {
  return new ApiError(503, "AI_UNAVAILABLE", "The AI provider is unavailable.");
}

function notConfigured() {
  return new ApiError(503, "AI_NOT_CONFIGURED", "AI is not configured.");
}

export class MockAiProvider implements AiProvider {
  private render(input: AiProviderInput) {
    if (input.kind === "briefing") {
      const { counts } = input.context as AiBriefingContext;
      return `Today: ${counts.expiring} expiring, ${counts.overdue_balance} balances overdue, ${counts.followups_due} follow-up due, ${counts.unanswered_enquiries} unanswered enquiries, ${counts.inactive_members} inactive members.`;
    }
    const { member, template } = input.context as AiDraftContext;
    return `Hi ${member.first_name}, this is a reminder about your ${member.plan_name} membership. ${template}`;
  }

  async *stream(input: AiProviderInput): AsyncIterable<AiProviderChunk> {
    const text = this.render(input);
    const split = Math.ceil(text.length / 2);
    yield { text: text.slice(0, split) };
    yield { text: text.slice(split), promptTokens: 120, completionTokens: 60 };
  }

  async complete(input: AiProviderInput): Promise<AiProviderResult> {
    return { text: this.render(input), promptTokens: 120, completionTokens: 60 };
  }
}

type OpenAiConfig = { apiKey: string; model: string; baseUrl: string };

type OpenAiStreamFrame = {
  choices?: Array<{ delta?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: unknown;
};

type OpenAiCompletion = {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};

export class OpenAiProvider implements AiProvider {
  constructor(
    private readonly config: OpenAiConfig,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  private async request(input: AiProviderInput, stream: boolean, signal?: AbortSignal) {
    try {
      return await this.fetchImpl(`${this.config.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.config.apiKey}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: [
            { role: "system", content: input.system },
            { role: "user", content: JSON.stringify(input.context) }
          ],
          max_tokens: input.maxTokens,
          stream,
          ...(stream ? { stream_options: { include_usage: true } } : {})
        }),
        signal
      });
    } catch {
      throw unavailable();
    }
  }

  async *stream(
    input: AiProviderInput,
    { signal }: { signal?: AbortSignal } = {}
  ): AsyncIterable<AiProviderChunk> {
    const response = await this.request(input, true, signal);
    if (!response.ok || !response.body) throw unavailable();

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let promptTokens: number | undefined;
    let completionTokens: number | undefined;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf("\n");
      while (boundary >= 0) {
        const line = buffer.slice(0, boundary).trim();
        buffer = buffer.slice(boundary + 1);
        if (line.startsWith("data: ")) {
          const data = line.slice(6).trim();
          if (data && data !== "[DONE]") {
            let frame: OpenAiStreamFrame;
            try {
              frame = JSON.parse(data) as OpenAiStreamFrame;
            } catch {
              throw unavailable();
            }
            if (frame.error) throw unavailable();
            const text = frame.choices?.[0]?.delta?.content;
            if (typeof text === "string" && text.length > 0) yield { text };
            if (frame.usage) {
              promptTokens = frame.usage.prompt_tokens ?? 0;
              completionTokens = frame.usage.completion_tokens ?? 0;
            }
          }
        }
        boundary = buffer.indexOf("\n");
      }
    }

    if (promptTokens !== undefined || completionTokens !== undefined) {
      yield { text: "", promptTokens, completionTokens };
    }
  }

  async complete(
    input: AiProviderInput,
    { signal }: { signal?: AbortSignal } = {}
  ): Promise<AiProviderResult> {
    const response = await this.request(input, false, signal);
    if (!response.ok) throw unavailable();
    let body: OpenAiCompletion;
    try {
      body = (await response.json()) as OpenAiCompletion;
    } catch {
      throw unavailable();
    }
    const text = body.choices?.[0]?.message?.content;
    if (typeof text !== "string") throw unavailable();
    return {
      text,
      promptTokens: body.usage?.prompt_tokens ?? 0,
      completionTokens: body.usage?.completion_tokens ?? 0
    };
  }
}

export function createProvider(env: Env): AiProvider {
  if (env.AI_PROVIDER === "mock") return new MockAiProvider();
  if (env.AI_PROVIDER === "openai") {
    if (!env.AI_API_KEY || !env.AI_MODEL) throw notConfigured();
    return new OpenAiProvider({
      apiKey: env.AI_API_KEY,
      model: env.AI_MODEL,
      baseUrl: env.AI_BASE_URL ?? "https://api.openai.com/v1"
    });
  }
  throw notConfigured();
}
