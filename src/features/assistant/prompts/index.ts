import { BASE_PROMPT } from "@/features/assistant/prompts/base";
import { ADMIN_PROMPT, RESIDENT_PROMPT, SUPER_ADMIN_PROMPT } from "@/features/assistant/prompts/roles";
export { buildContextPrompt } from "@/features/assistant/prompts/context";

export function buildSystemPrompt(isAdmin: boolean, isSuperAdmin: boolean): string {
  return [BASE_PROMPT, isAdmin ? ADMIN_PROMPT : RESIDENT_PROMPT, isSuperAdmin && SUPER_ADMIN_PROMPT]
    .filter(Boolean)
    .join("\n\n");
}
