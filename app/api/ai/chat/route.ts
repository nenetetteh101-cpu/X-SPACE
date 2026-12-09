import { buildChatSystemPrompt } from "@/lib/server/ai/context";
import { getAiConfig } from "@/lib/server/ai/config";
import { ChatInputError, parseChatMessages } from "@/lib/server/ai/messages";
import {
  AiProviderError,
  openCompletionStream,
} from "@/lib/server/ai/nvidia";
import { checkRateLimit } from "@/lib/server/ai/rate-limit";
import { getCurrentUser } from "@/lib/server/auth/context";
import { getDb } from "@/lib/server/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status: number, headers?: HeadersInit) {
  return Response.json({ error: message }, { status, headers });
}

/**
 * POST /api/ai/chat
 *
 * Streams an assistant reply as plain UTF-8 text. The browser only ever sees
 * assistant text — the NVIDIA key, system prompt and provider SSE framing stay
 * on the server.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return jsonError("Sign in to chat with X-Pace AI.", 401);
  }

  const config = getAiConfig();
  if (!config) {
    return jsonError(
      "X-Pace AI is not configured yet. Add NVIDIA_API_KEY to the server environment.",
      503,
    );
  }

  const limit = checkRateLimit(user.id);
  if (!limit.allowed) {
    return jsonError(
      "You're sending messages too quickly. Please wait a moment and try again.",
      429,
      { "retry-after": String(limit.retryAfterSeconds) },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  let messages;
  try {
    messages = parseChatMessages((body as { messages?: unknown } | null)?.messages);
  } catch (error) {
    const message =
      error instanceof ChatInputError ? error.message : "Invalid messages.";
    return jsonError(message, 400);
  }

  const systemPrompt = await buildChatSystemPrompt(
    await getDb(),
    user,
    messages,
  );

  let stream: ReadableStream<Uint8Array>;
  try {
    stream = await openCompletionStream(
      [{ role: "system", content: systemPrompt }, ...messages],
      config,
      request.signal,
    );
  } catch (error) {
    if (error instanceof AiProviderError) {
      console.error("[x-pace-ai]", error.message);
      return jsonError(
        "X-Pace AI couldn't reach NVIDIA. Check the API key and model, then try again.",
        502,
      );
    }
    if (error instanceof Error && error.name === "AbortError") {
      return new Response(null, { status: 499 });
    }
    console.error("[x-pace-ai] unexpected error", error);
    return jsonError("X-Pace AI is unavailable right now.", 502);
  }

  return new Response(stream, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store, no-transform",
      // Hint to proxies (e.g. nginx) not to buffer the stream.
      "x-accel-buffering": "no",
    },
  });
}
