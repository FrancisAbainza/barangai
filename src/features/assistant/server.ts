import { convertToModelMessages, isToolUIPart, stepCountIs, streamText, type UIMessage } from "ai";
import { assistantModelConfig } from "@/features/assistant/config/model";
import { asksForSubmittableForm } from "@/features/assistant/context/form-request-intent";
import { createRejectionResponse, screenMessage } from "@/features/assistant/context/message-screening";
import { sanitizeMessages } from "@/features/assistant/context/message-sanitizing";
import { getRelevantContext } from "@/features/assistant/context/knowledge-base-search";
import type { PortalActionOutput } from "@/features/assistant/portal-actions/catalog";
import { FORM_ACTIONS } from "@/features/assistant/portal-actions/form-actions";
import { buildContextPrompt, buildSystemPrompt } from "@/features/assistant/prompts";
import { buildAssistantTools } from "@/features/assistant/tools";
import { getSharedUserLocation } from "@/features/assistant/tools/shared/get-user-location";

const MAX_FAILED_ACTIONS = 3;

export async function streamAssistantReply({
  messages: receivedMessages,
  userId,
  isAdmin,
  isSuperAdmin,
  openPage,
}: {
  messages: UIMessage[];
  userId: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  openPage?: string;
}) {
  const messages = sanitizeMessages(receivedMessages);
  // Together, so the check doesn't delay the reply.
  const [rejection, knowledgeBase] = await Promise.all([
    screenMessage(messages),
    getRelevantContext(messages, isAdmin, openPage),
  ]);
  if (rejection) return createRejectionResponse(rejection);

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
      openPage,
    }),
    buildContextPrompt(knowledgeBase),
  ]
    .filter(Boolean)
    .join("\n\n");

  // When the user asks for something that has a form, the first step has to be its link or the action
  // that does it, not a reply that only explains it. Not when the browser has just answered a tool:
  // the chat comes back for the same message, which would propose the action again.
  const formActions = Object.values(FORM_ACTIONS).map(({ name }) => name);
  const formTools = ["getFormLink", ...new Set(formActions)].filter((name) => name in tools) as (keyof typeof tools)[];
  const startWithForm = messages.at(-1)?.role === "user" && asksForSubmittableForm(messages, isAdmin);
  // Past this, it has to explain the problem instead of trying the action again.
  const failedActions = (messages.at(-1)?.parts ?? []).filter(
    (part) => isToolUIPart(part) && (part.output as PortalActionOutput | undefined)?.outcome === "failed",
  );
  const hasFailedTooOften = failedActions.length >= MAX_FAILED_ACTIONS;

  const result = streamText({
    model: assistantModelConfig.model,
    system: systemPrompt,
    messages: await convertToModelMessages(messages, { tools, ignoreIncompleteToolCalls: true }),
    tools,
    stopWhen: stepCountIs(assistantModelConfig.maxSteps),
    providerOptions: assistantModelConfig.providerOptions,
    prepareStep: ({ stepNumber }) => {
      if (hasFailedTooOften) return { toolChoice: "none" };
      return startWithForm && stepNumber === 0 ? { toolChoice: "required", activeTools: formTools } : undefined;
    },
  });

  return result.toUIMessageStreamResponse();
}
