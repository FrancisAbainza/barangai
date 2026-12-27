// Server-only — never import in Client Components.
import { openai, type OpenAILanguageModelResponsesOptions } from "@ai-sdk/openai";

// Writes the assistant's replies and knowledge base search queries, and reads complaints.
export const textModel = openai("gpt-6-luna");

export const textModelOptions = {
  // The installed SDK doesn't know this is a reasoning model, and would ignore the effort.
  forceReasoning: true,
  reasoningEffort: "low",
  reasoningSummary: null,
} satisfies OpenAILanguageModelResponsesOptions;
