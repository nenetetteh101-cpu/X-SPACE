"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Loader2, Send, Sparkles, Square, Trash2, X } from "lucide-react";
import styles from "./ai-chat.module.css";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const GREETING: ChatMessage = {
  role: "assistant",
  content:
    "Hi! I'm X-Pace AI. I can search live listings for available homes and spaces — give me an area, a monthly budget or a number of bedrooms.",
};

const SUGGESTIONS = [
  "Find me a studio in Accra",
  "Show family homes in East Legon under GH₵3,000",
  "How does the advance payment work?",
];

/** Older turns are dropped before sending to keep prompts small. */
const MAX_HISTORY = 12;

export function AiChat({ configured }: { configured: boolean }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  function close() {
    abortRef.current?.abort();
    setOpen(false);
  }

  function startNew() {
    abortRef.current?.abort();
    setMessages([GREETING]);
    setInput("");
    setError(null);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, pending, error]);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function send(raw: string) {
    const content = raw.trim();
    if (!content || pending) return;

    if (!configured) {
      setError(
        "X-Pace AI isn't configured yet. Add NVIDIA_API_KEY to the server and restart.",
      );
      return;
    }

    setError(null);
    setInput("");

    const history = [...messages, { role: "user" as const, content }].slice(
      -MAX_HISTORY,
    );

    setMessages(history);
    setPending(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let message = "X-Pace AI is unavailable right now.";
        try {
          const data = (await response.json()) as { error?: unknown };
          if (typeof data.error === "string") message = data.error;
        } catch {
          // Non-JSON error body — keep the default message.
        }
        throw new Error(message);
      }

      if (!response.body) {
        throw new Error("X-Pace AI returned an empty response.");
      }

      setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setMessages((prev) => replaceLastAssistant(prev, accumulated));
      }
      accumulated += decoder.decode();
      setMessages((prev) =>
        replaceLastAssistant(prev, accumulated.trim() || "…"),
      );
    } catch (caught) {
      const aborted = caught instanceof Error && caught.name === "AbortError";
      if (aborted) {
        // Keep any text that already streamed; drop an empty placeholder.
        setMessages((prev) => dropEmptyAssistant(prev));
      } else {
        setError(
          caught instanceof Error
            ? caught.message
            : "X-Pace AI is unavailable right now.",
        );
        setMessages((prev) => dropEmptyAssistant(prev));
      }
    } finally {
      setPending(false);
      abortRef.current = null;
    }
  }

  const last = messages[messages.length - 1];
  const showTyping = pending && last?.role !== "assistant";

  return (
    <>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="xp-ai-panel"
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full border border-primary/40 bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className={styles.pulse}>
            <Sparkles className="size-4" aria-hidden />
          </span>
          X-Pace AI
        </button>
      ) : null}

      {open ? (
        <div
          id="xp-ai-panel"
          role="dialog"
          aria-label="X-Pace AI assistant"
          className="fixed inset-x-3 bottom-3 top-3 z-50 flex flex-col overflow-hidden rounded-3xl border border-border bg-card/95 shadow-2xl backdrop-blur sm:inset-auto sm:bottom-24 sm:right-5 sm:h-[560px] sm:w-[400px]"
        >
          <header className="flex items-center gap-3 border-b border-border/70 px-4 py-3">
            <span className="grid size-9 place-items-center rounded-xl bg-primary/15 text-primary">
              <Bot className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">X-Pace AI</p>
              <p className="truncate text-xs text-muted-foreground">
                {configured
                  ? "Grounded in live listings"
                  : "Not configured yet"}
              </p>
            </div>
            <button
              type="button"
              onClick={startNew}
              title="Start a new chat"
              aria-label="Start a new chat"
              className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={close}
              title="Close"
              aria-label="Close X-Pace AI"
              className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <X className="size-4" aria-hidden />
            </button>
          </header>

          <div
            ref={listRef}
            role="log"
            aria-live="polite"
            aria-label="Conversation"
            className={`flex-1 space-y-3 overflow-y-auto px-4 py-4 ${styles.scroll}`}
          >
            {!configured ? (
              <div className="rounded-2xl border border-warning/40 bg-warning/10 p-3 text-sm">
                <p className="font-medium text-foreground">
                  X-Pace AI isn&apos;t configured yet
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Add{" "}
                  <code className="rounded bg-muted px-1 py-0.5">
                    NVIDIA_API_KEY
                  </code>{" "}
                  to{" "}
                  <code className="rounded bg-muted px-1 py-0.5">
                    .env.local
                  </code>{" "}
                  and restart the server. See <code>AI.md</code>.
                </p>
              </div>
            ) : null}

            {messages.map((message, index) => (
              <Bubble
                key={index}
                message={message}
                streaming={
                  pending &&
                  index === messages.length - 1 &&
                  message.role === "assistant"
                }
              />
            ))}

            {showTyping ? <TypingBubble /> : null}
          </div>

          {error ? (
            <p
              role="alert"
              className="mx-4 mb-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-foreground"
            >
              {error}
            </p>
          ) : null}

          {messages.length === 1 && configured ? (
            <div className="flex flex-wrap gap-2 px-4 pb-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void send(suggestion)}
                  disabled={pending}
                  className="rounded-full border border-border bg-background px-3 py-1.5 text-left text-xs text-muted-foreground transition hover:border-primary/50 hover:text-foreground disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          ) : null}

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send(input);
            }}
            className="border-t border-border/70 p-3"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void send(input);
                  }
                }}
                rows={1}
                maxLength={2_000}
                disabled={!configured}
                placeholder={
                  configured
                    ? "Ask about homes or bookings…"
                    : "Add NVIDIA_API_KEY to enable chat"
                }
                aria-label="Message X-Pace AI"
                className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              />
              {pending ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  title="Stop generating"
                  aria-label="Stop generating"
                  className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-background text-foreground transition hover:bg-accent"
                >
                  <Square className="size-4 fill-current" aria-hidden />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!configured || !input.trim()}
                  title="Send message"
                  aria-label="Send message"
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
                >
                  <Send className="size-4" aria-hidden />
                </button>
              )}
            </div>
            <p className="mt-2 px-1 text-[11px] text-muted-foreground">
              Powered by NVIDIA · answers can be wrong, confirm details before
              paying.
            </p>
          </form>
        </div>
      ) : null}
    </>
  );
}

function replaceLastAssistant(
  messages: ChatMessage[],
  content: string,
): ChatMessage[] {
  const copy = [...messages];
  const lastIndex = copy.length - 1;
  if (lastIndex >= 0 && copy[lastIndex].role === "assistant") {
    copy[lastIndex] = { role: "assistant", content };
  }
  return copy;
}

function dropEmptyAssistant(messages: ChatMessage[]): ChatMessage[] {
  const last = messages[messages.length - 1];
  if (last?.role === "assistant" && last.content === "") {
    return messages.slice(0, -1);
  }
  return messages;
}

function Bubble({
  message,
  streaming,
}: {
  message: ChatMessage;
  streaming: boolean;
}) {
  const isUser = message.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser ? (
        <span className="mr-2 mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
          <Bot className="size-4" aria-hidden />
        </span>
      ) : null}
      <div
        className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
          isUser
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-foreground"
        }`}
      >
        {message.content}
        {streaming ? <span className={styles.caret} aria-hidden /> : null}
      </div>
    </div>
  );
}

function TypingBubble() {
  return (
    <div className="flex justify-start">
      <span className="mr-2 mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
        <Bot className="size-4" aria-hidden />
      </span>
      <div className="flex items-center gap-1.5 rounded-2xl bg-muted px-4 py-3">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        <span className="text-xs text-muted-foreground">Thinking…</span>
      </div>
    </div>
  );
}
