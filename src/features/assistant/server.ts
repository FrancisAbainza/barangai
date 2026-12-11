import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { assistantModelConfig } from "@/features/assistant/config/model";
import { shouldPrioritizeFormLink } from "@/features/assistant/context/form-request-intent";
import { getRelevantContext } from "@/features/assistant/context/knowledge-base-search";
import { buildContextPrompt, buildSystemPrompt } from "@/features/assistant/prompts";
import { buildAssistantTools } from "@/features/assistant/tools";
import { getSharedUserLocation } from "@/features/assistant/tools/shared/get-user-location";

export async function streamAssistantReply({
  messages,
  userId,
  isAdmin,
  isSuperAdmin,
}: {
  messages: UIMessage[];
  userId: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
}) {
  const knowledgeBase = await getRelevantContext(messages, isAdmin);
  const toolContext = {
    userId,
    isSuperAdmin,
    userLocation: getSharedUserLocation(messages),
  };
  const tools = buildAssistantTools(toolContext, isAdmin);

  const systemPrompt = [
    buildSystemPrompt({
      isAdmin,
      isSuperAdmin,
      userId,
      hasRelevantContext: Boolean(knowledgeBase),
    }),
    buildContextPrompt(knowledgeBase),
  ]
    .filter(Boolean)
    .join("\n\n");

  const prioritizeFormLink = shouldPrioritizeFormLink(messages, isAdmin);
  const result = streamText({
    model: assistantModelConfig.model,
    temperature: assistantModelConfig.temperature,
    system: systemPrompt,
    messages: await convertToModelMessages(messages, { tools, ignoreIncompleteToolCalls: true }),
    tools,
    stopWhen: stepCountIs(assistantModelConfig.maxSteps),
    providerOptions: { openai: { parallelToolCalls: assistantModelConfig.parallelToolCalls } },
    prepareStep: ({ stepNumber }) =>
      prioritizeFormLink && stepNumber === 0
        ? { toolChoice: { type: "tool", toolName: "getFormLink" } }
        : undefined,
  });

  return result.toUIMessageStreamResponse();
}
