import { afterEach, describe, expect, it, vi } from "vitest";
import type { AiConfig } from "@/lib/server/ai/config";
import {
  AiProviderError,
  buildProviderRequest,
  openCompletionStream,
  parseSseLine,
} from "@/lib/server/ai/nvidia";

const config: AiConfig = {
  apiKey: "nvapi-test",
  baseUrl: "https://example.test/v1",
  model: "meta/llama-3.1-8b-instruct",
  maxTokens: 256,
  temperature: 0.2,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parseSseLine", () => {
  it("extracts delta text", () => {
    expect(
      parseSseLine('data: {"choices":[{"delta":{"content":"Hello"}}]}'),
    ).toEqual({ done: false, text: "Hello" });
  });

  it("detects the done sentinel", () => {
    expect(parseSseLine("data: [DONE]")).toEqual({ done: true });
  });

  it("ignores comments, empty deltas and malformed payloads", () => {
    expect(parseSseLine(": keep-alive")).toBeNull();
    expect(parseSseLine("")).toBeNull();
    expect(parseSseLine("data: {}")).toBeNull();
    expect(parseSseLine("data: not-json")).toBeNull();
    expect(
      parseSseLine('data: {"choices":[{"delta":{"role":"assistant"}}]}'),
    ).toBeNull();
  });
});

describe("buildProviderRequest", () => {
  it("builds an OpenAI-compatible streaming request", () => {
    const body = buildProviderRequest(
      [
        { role: "system", content: "You are X-Pace AI." },
        { role: "user", content: "Hi" },
      ],
      config,
    );

    expect(body).toEqual({
      model: "meta/llama-3.1-8b-instruct",
      messages: [
        { role: "system", content: "You are X-Pace AI." },
        { role: "user", content: "Hi" },
      ],
      temperature: 0.2,
      top_p: 1,
      max_tokens: 256,
      stream: true,
    });
  });
});

describe("openCompletionStream", () => {
  it("streams only assistant text and sends the API key", async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n',
          ),
        );
        // Split a JSON line across two network chunks.
        controller.enqueue(
          encoder.encode('data: {"choices":[{"delta":{"content":" wo'),
        );
        controller.enqueue(
          encoder.encode('rld"}}]}\n\ndata: [DONE]\n\n'),
        );
        controller.close();
      },
    });

    const fetchMock = vi.fn(async () => new Response(body, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const stream = await openCompletionStream(
      [{ role: "user", content: "Hi" }],
      config,
      new AbortController().signal,
    );
    const text = await new Response(stream).text();

    expect(text).toBe("Hello world");
    expect(fetchMock).toHaveBeenCalledOnce();
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(init.headers).toMatchObject({
      Authorization: "Bearer nvapi-test",
    });
  });

  it("throws a provider error before streaming on a bad status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("invalid key", { status: 401 })),
    );

    await expect(
      openCompletionStream(
        [{ role: "user", content: "Hi" }],
        config,
        new AbortController().signal,
      ),
    ).rejects.toBeInstanceOf(AiProviderError);

    await expect(
      openCompletionStream(
        [{ role: "user", content: "Hi" }],
        config,
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ status: 401 });
  });
});
