import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { assistantModelConfig } from "@/features/assistant/config/model";
import { getAssistantContext } from "@/features/assistant/context";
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
  const context = await getAssistantContext(messages, isAdmin);
  const toolContext = {
    userId,
    isSuperAdmin,
    userLocation: getSharedUserLocation(messages),
  };
  const tools = buildAssistantTools(toolContext, isAdmin);

  const systemPrompt = [buildSystemPrompt(isAdmin, isSuperAdmin), buildContextPrompt(context.knowledgeBase)]
    .filter(Boolean)
    .join("\n\n");

  console.log(systemPrompt)

  const result = streamText({
    model: assistantModelConfig.model,
    temperature: assistantModelConfig.temperature,
    system: systemPrompt,
    messages: await convertToModelMessages(messages, { tools, ignoreIncompleteToolCalls: true }),
    tools,
    stopWhen: stepCountIs(assistantModelConfig.maxSteps),
    providerOptions: { openai: { parallelToolCalls: assistantModelConfig.parallelToolCalls } },
  });

  return result.toUIMessageStreamResponse();
}
