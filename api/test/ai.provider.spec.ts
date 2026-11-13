import { expect, it } from "vitest";
import { MockAiProvider, OpenAiProvider, createProvider } from "../src/ai/ai.provider.js";
import type { AiProviderChunk } from "../src/ai/ai.types.js";
import type { Env } from "../src/config/env.js";

const counts = {
  expiring: 3,
  overdue_balance: 2,
  followups_due: 1,
  unanswered_enquiries: 0,
  inactive_members: 4
};

function sseResponse(lines: string[]) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const line of lines) controller.enqueue(encoder.encode(line));
        controller.close();
      }
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } }
  );
}

it("mock briefing text is deterministic and reflects the counts", async () => {
  const provider = new MockAiProvider();
  const chunks: AiProviderChunk[] = [];
  for await (const chunk of provider.stream({
    kind: "briefing",
    system: "s",
    context: { counts },
    maxTokens: 100
  })) {
    chunks.push(chunk);
  }

  expect(chunks.map((chunk) => chunk.text).join("")).toBe(
    "Today: 3 expiring, 2 balances overdue, 1 follow-up due, 0 unanswered enquiries, 4 inactive members."
  );
  expect(chunks.at(-1)).toMatchObject({ promptTokens: 120, completionTokens: 60 });
});

it("openai stream parses deltas and usage", async () => {
  const provider = new OpenAiProvider(
    { apiKey: "k", model: "m", baseUrl: "http://example.test/v1" },
    (async () =>
      sseResponse([
        'data: {"choices":[{"delta":{"content":"Hi "}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"there"}}]}\n\n',
        'data: {"choices":[],"usage":{"prompt_tokens":12,"completion_tokens":3}}\n\n',
        "data: [DONE]\n\n"
      ])) as typeof fetch
  );

  const chunks: AiProviderChunk[] = [];
  for await (const chunk of provider.stream({
    kind: "briefing",
    system: "s",
    context: { counts },
    maxTokens: 100
  })) {
    chunks.push(chunk);
  }

  expect(chunks.map((chunk) => chunk.text).join("")).toBe("Hi there");
  expect(chunks.at(-1)).toMatchObject({ promptTokens: 12, completionTokens: 3 });
});

it("openai sends the expected request shape", async () => {
  let captured: { url: string; init?: RequestInit } | undefined;
  const provider = new OpenAiProvider(
    { apiKey: "k", model: "m", baseUrl: "http://example.test/v1/" },
    (async (url: string | URL | Request, init?: RequestInit) => {
      captured = { url: String(url), init };
      return sseResponse(["data: [DONE]\n\n"]);
    }) as typeof fetch
  );

  for await (const chunk of provider.stream({
    kind: "briefing",
    system: "s",
    context: { counts },
    maxTokens: 100
  })) {
    void chunk;
  }

  expect(captured?.url).toBe("http://example.test/v1/chat/completions");
  expect(captured?.init?.method).toBe("POST");
  const headers = captured?.init?.headers as Record<string, string>;
  expect(headers.authorization).toBe("Bearer k");
  expect(headers["content-type"]).toBe("application/json");
  expect(JSON.parse(String(captured?.init?.body))).toEqual({
    model: "m",
    messages: [
      { role: "system", content: "s" },
      { role: "user", content: JSON.stringify({ counts }) }
    ],
    max_tokens: 100,
    stream: true,
    stream_options: { include_usage: true }
  });
});

it("openai complete parses the message and usage", async () => {
  const provider = new OpenAiProvider(
    { apiKey: "k", model: "m", baseUrl: "http://example.test/v1" },
    (async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: "Hello" } }],
          usage: { prompt_tokens: 7, completion_tokens: 2 }
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )) as typeof fetch
  );

  await expect(
    provider.complete({ kind: "draft", system: "s", context: {}, maxTokens: 10 })
  ).resolves.toEqual({ text: "Hello", promptTokens: 7, completionTokens: 2 });
});

it("openai error frames throw AI_UNAVAILABLE", async () => {
  const provider = new OpenAiProvider(
    { apiKey: "k", model: "m", baseUrl: "http://example.test/v1" },
    (async () => sseResponse(['data: {"error":{"message":"boom"}}\n\n'])) as typeof fetch
  );

  const iterate = async () => {
    for await (const chunk of provider.stream({
      kind: "briefing",
      system: "s",
      context: {},
      maxTokens: 10
    })) {
      void chunk;
    }
  };
  await expect(iterate()).rejects.toMatchObject({ status: 503, code: "AI_UNAVAILABLE" });
});

it("openai non-OK responses throw AI_UNAVAILABLE", async () => {
  const provider = new OpenAiProvider(
    { apiKey: "k", model: "m", baseUrl: "http://example.test/v1" },
    (async () => new Response("nope", { status: 500 })) as typeof fetch
  );

  await expect(
    provider.complete({ kind: "draft", system: "s", context: {}, maxTokens: 10 })
  ).rejects.toMatchObject({ status: 503, code: "AI_UNAVAILABLE" });
});

it("a malformed frame throws AI_UNAVAILABLE", async () => {
  const provider = new OpenAiProvider(
    { apiKey: "k", model: "m", baseUrl: "http://example.test/v1" },
    (async () => sseResponse(["data: not-json\n\n"])) as typeof fetch
  );

  const iterate = async () => {
    for await (const chunk of provider.stream({
      kind: "briefing",
      system: "s",
      context: {},
      maxTokens: 10
    })) {
      void chunk;
    }
  };
  await expect(iterate()).rejects.toMatchObject({ status: 503, code: "AI_UNAVAILABLE" });
});

it("unsupported providers throw AI_NOT_CONFIGURED", () => {
  const env = { AI_PROVIDER: "anthropic", AI_DAILY_QUOTA: 20 } as Env;
  try {
    createProvider(env);
    expect.unreachable();
  } catch (error) {
    expect(error).toMatchObject({ status: 503, code: "AI_NOT_CONFIGURED" });
  }
});

it("openai requires both a key and a model", () => {
  for (const env of [
    { AI_PROVIDER: "openai", AI_MODEL: "m" },
    { AI_PROVIDER: "openai", AI_API_KEY: "k" }
  ]) {
    try {
      createProvider(env as Env);
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({ status: 503, code: "AI_NOT_CONFIGURED" });
    }
  }
});
