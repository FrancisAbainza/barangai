import { openai } from "@ai-sdk/openai";

export const assistantModelConfig = {
  model: openai("gpt-4o-mini"),
  temperature: 0.2,
  maxSteps: 8,
  parallelToolCalls: false,
} as const;
