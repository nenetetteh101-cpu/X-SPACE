import { isAiConfigured } from "@/lib/server/ai/config";
import { AiChat } from "./ai-chat";

/**
 * Server wrapper that reads the AI configuration (server-only env) and renders
 * the client chat widget with the right "configured" state.
 */
export function AiChatLauncher() {
  return <AiChat configured={isAiConfigured()} />;
}
