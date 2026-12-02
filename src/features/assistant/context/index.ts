import type { UIMessage } from "ai";
import { getRelevantContext } from "@/features/assistant/context/knowledge-base-search";

export async function getAssistantContext(messages: UIMessage[], isAdmin: boolean) {
  return { knowledgeBase: await getRelevantContext(messages, isAdmin) };
}
