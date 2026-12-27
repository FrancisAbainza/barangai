import { textModel, textModelOptions } from "@/lib/openai";

export const assistantModelConfig = {
  model: textModel,
  maxSteps: 8,
  providerOptions: { openai: { ...textModelOptions, parallelToolCalls: false } },
} as const;
