import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_NVIDIA_BASE_URL,
  DEFAULT_NVIDIA_MODEL,
  getAiConfig,
  isAiConfigured,
} from "@/lib/server/ai/config";

afterEach(() => {
  vi.unstubAllEnvs();
});

function stubKey(value: string) {
  vi.stubEnv("NVIDIA_API_KEY", value);
  vi.stubEnv("NVIDIA_BASE_URL", "");
  vi.stubEnv("NVIDIA_MODEL", "");
  vi.stubEnv("NVIDIA_MAX_TOKENS", "");
  vi.stubEnv("NVIDIA_TEMPERATURE", "");
}

describe("getAiConfig", () => {
  it("returns null without an API key", () => {
    stubKey("");
    expect(getAiConfig()).toBeNull();
    expect(isAiConfigured()).toBe(false);
  });

  it("uses safe defaults when only the key is set", () => {
    stubKey("  nvapi-test  ");

    const config = getAiConfig();
    expect(config).not.toBeNull();
    expect(config?.apiKey).toBe("nvapi-test");
    expect(config?.baseUrl).toBe(DEFAULT_NVIDIA_BASE_URL);
    expect(config?.model).toBe(DEFAULT_NVIDIA_MODEL);
    expect(config?.maxTokens).toBe(512);
    expect(config?.temperature).toBe(0.4);
  });

  it("honours overrides and clamps numeric settings", () => {
    vi.stubEnv("NVIDIA_API_KEY", "key");
    vi.stubEnv("NVIDIA_BASE_URL", "https://example.test/v1///");
    vi.stubEnv("NVIDIA_MODEL", "openai/gpt-oss-120b");
    vi.stubEnv("NVIDIA_MAX_TOKENS", "99999");
    vi.stubEnv("NVIDIA_TEMPERATURE", "9");

    const config = getAiConfig();
    expect(config?.baseUrl).toBe("https://example.test/v1");
    expect(config?.model).toBe("openai/gpt-oss-120b");
    expect(config?.maxTokens).toBe(2048);
    expect(config?.temperature).toBe(1.5);
  });
});
