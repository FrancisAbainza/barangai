import type z from "zod";
import type { PortalActionPreview } from "@/features/assistant/portal-actions/catalog";

export type ActionError = { error: string };

export type ActionResult = {
  // What was saved, e.g. "DR-12 is now Rejected." Include any id or link the assistant needs next.
  message: string;
  // Files the change left unused. The browser deletes them, since /api/r2 checks whose they are.
  unusedFiles?: { key?: string }[];
};

export type PreparedAction = {
  preview: PortalActionPreview;
  // `seenUpdatedAt` is the `updatedAt` of the preview the user confirmed.
  run: (seenUpdatedAt?: Date) => Promise<ActionError | ActionResult>;
};

export type PortalActionDefinition<Schema extends z.ZodType = z.ZodType> = {
  // For the model: what it does and when to use it.
  description: string;
  inputSchema: Schema;
  // Looks up the record and checks that the change is allowed. It runs twice, to show the card and
  // again when the user confirms it, so it must not change anything. `run` does that.
  prepare: (input: z.infer<Schema>) => Promise<ActionError | PreparedAction>;
};

// Infers the input's type from its schema.
export function defineAction<Schema extends z.ZodType>(definition: PortalActionDefinition<Schema>) {
  // The registry holds actions with different inputs. confirmPortalAction checks the input against the
  // action's own schema before calling it.
  return definition as unknown as PortalActionDefinition;
}
