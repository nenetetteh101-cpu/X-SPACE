/**
 * X-Pace AI configuration.
 *
 * The assistant talks to NVIDIA's hosted NIM API, which speaks the
 * OpenAI-compatible `/chat/completions` protocol. Only the server reads these
 * values — the API key is never sent to the browser.
 */

export interface AiConfig {
  apiKey: string;
  /** OpenAI-compatible base URL, without a trailing slash. */
  baseUrl: string;
  model: string;
  maxTokens: number;
  temperature: number;
}

export const DEFAULT_NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";
/**
 * `meta/llama-3.1-8b-instruct` reached end-of-life on NVIDIA's hosted API in
 * August 2026. This small Nemotron model is fast, returns plain content (no
 * reasoning preamble) and is available on the free catalog.
 */
export const DEFAULT_NVIDIA_MODEL = "nvidia/nemotron-3.5-bolt-e4b";

function intFromEnv(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || raw === undefined || raw.trim() === "") {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

function floatFromEnv(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || raw === undefined || raw.trim() === "") {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

/**
 * Returns the active configuration, or `null` when no NVIDIA key is set.
 * Reading the environment on every call keeps the app testable and lets a
 * server restart pick up a newly added key.
 */
export function getAiConfig(): AiConfig | null {
  const apiKey = process.env.NVIDIA_API_KEY?.trim();
  if (!apiKey) return null;

  const baseUrl = (
    process.env.NVIDIA_BASE_URL?.trim() || DEFAULT_NVIDIA_BASE_URL
  ).replace(/\/+$/, "");

  return {
    apiKey,
    baseUrl,
    model: process.env.NVIDIA_MODEL?.trim() || DEFAULT_NVIDIA_MODEL,
    maxTokens: intFromEnv(process.env.NVIDIA_MAX_TOKENS, 512, 64, 2048),
    temperature: floatFromEnv(process.env.NVIDIA_TEMPERATURE, 0.4, 0, 1.5),
  };
}

/** Whether X-Pace AI can serve requests in this environment. */
export function isAiConfigured(): boolean {
  return getAiConfig() !== null;
}
