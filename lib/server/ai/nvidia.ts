import type { AiConfig } from "./config";
import type { ChatRole } from "./messages";

/** A message in the OpenAI-compatible wire format. */
export interface ProviderMessage {
  role: ChatRole | "system";
  content: string;
}

/** Thrown when NVIDIA rejects the request or the network fails. */
export class AiProviderError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}

export interface ProviderRequestBody {
  model: string;
  messages: ProviderMessage[];
  temperature: number;
  top_p: number;
  max_tokens: number;
  stream: true;
}

/** The exact JSON body sent to `/chat/completions`. Pure and testable. */
export function buildProviderRequest(
  messages: ProviderMessage[],
  config: AiConfig,
): ProviderRequestBody {
  return {
    model: config.model,
    messages,
    temperature: config.temperature,
    top_p: 1,
    max_tokens: config.maxTokens,
    stream: true,
  };
}

/** Result of parsing one line of the provider's server-sent events. */
export type ParsedSseLine =
  | { done: true }
  | { done: false; text: string }
  | null;

/**
 * Parses one SSE line from the streaming response.
 * Returns `null` for keep-alives, empty deltas and malformed lines so callers
 * can simply skip them.
 */
export function parseSseLine(line: string): ParsedSseLine {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return null;

  const payload = trimmed.slice(5).trim();
  if (!payload) return null;
  if (payload === "[DONE]") return { done: true };

  try {
    const parsed = JSON.parse(payload) as {
      choices?: Array<{ delta?: { content?: unknown } }>;
    };
    const text = parsed.choices?.[0]?.delta?.content;
    if (typeof text !== "string" || text.length === 0) return null;
    return { done: false, text };
  } catch {
    return null;
  }
}

function providerErrorMessage(status: number, detail: string): string {
  const hint = status === 401 || status === 403 ? " (check NVIDIA_API_KEY)" : "";
  const trimmed = detail.trim().slice(0, 300);
  return `NVIDIA API error ${status}${hint}${trimmed ? `: ${trimmed}` : ""}`;
}

/**
 * Calls NVIDIA's OpenAI-compatible chat endpoint and returns a stream of plain
 * UTF-8 text chunks. The SSE framing is stripped here so the browser receives
 * only assistant text.
 *
 * Throws `AiProviderError` before returning when the upstream request fails, so
 * the route can answer with a proper HTTP status instead of a broken stream.
 */
export async function openCompletionStream(
  messages: ProviderMessage[],
  config: AiConfig,
  signal: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(buildProviderRequest(messages, config)),
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new AiProviderError(
      0,
      error instanceof Error ? error.message : "network error",
    );
  }

  if (!response.ok || !response.body) {
    const detail = await response.text().catch(() => "");
    throw new AiProviderError(
      response.status,
      providerErrorMessage(response.status, detail),
    );
  }

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let finished = false;

  return response.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        if (finished) return;
        buffer += decoder.decode(chunk, { stream: true });

        let newline = buffer.indexOf("\n");
        while (newline !== -1) {
          const line = buffer.slice(0, newline).replace(/\r$/, "");
          buffer = buffer.slice(newline + 1);

          const parsed = parseSseLine(line);
          if (parsed?.done) {
            finished = true;
            return;
          }
          if (parsed && parsed.done === false) {
            controller.enqueue(encoder.encode(parsed.text));
          }

          newline = buffer.indexOf("\n");
        }
      },
      flush(controller) {
        if (finished) return;
        const parsed = parseSseLine(buffer);
        if (parsed && parsed.done === false) {
          controller.enqueue(encoder.encode(parsed.text));
        }
      },
    }),
  );
}
