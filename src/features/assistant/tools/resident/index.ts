import type { AssistantToolContext } from "@/features/assistant/tools";
import { buildGetMyAyudaTool } from "@/features/assistant/tools/resident/get-my-ayuda";
import { buildGetMySubmissionsTool } from "@/features/assistant/tools/resident/get-my-submissions";
import { buildSharedTools } from "@/features/assistant/tools/shared";

// The resident tool registry. Keep resident-only operations here and shared capabilities in both
// role registries.
export function buildResidentTools(context: AssistantToolContext) {
  return {
    ...buildSharedTools(context, "resident"),
    getMySubmissions: buildGetMySubmissionsTool(context),
    getMyAyuda: buildGetMyAyudaTool(context),
  };
}
