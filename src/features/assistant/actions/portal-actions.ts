"use server";

import { PORTAL_ACTION_DEFINITIONS } from "@/features/assistant/portal-actions";
import {
  isPortalActionName,
  PORTAL_ACTIONS,
  type PortalActionPreview,
} from "@/features/assistant/portal-actions/catalog";
import { getAuthRole } from "@/lib/auth";

// The chat's card calls these two: one to show what an action will do, and one once the user confirms
// it. Both can be called with anything, so the role and the input are checked here each time, and the
// domain's own server action checks again.

async function prepareAction(name: string, input: unknown) {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  if (!isPortalActionName(name) || (PORTAL_ACTIONS[name].audience === "admin") !== isAdmin) {
    return { error: "This account can't do that." };
  }

  const { inputSchema, prepare } = PORTAL_ACTION_DEFINITIONS[name];
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  return prepare(parsed.data);
}

export async function previewPortalAction(
  name: string,
  input: unknown
): Promise<{ error: string } | { preview: PortalActionPreview }> {
  const action = await prepareAction(name, input);
  return "error" in action ? { error: action.error } : { preview: action.preview };
}

export async function confirmPortalAction(
  name: string,
  input: unknown,
  seenUpdatedAt?: Date
): Promise<{ error: string } | { message: string; unusedFiles?: { key?: string }[] }> {
  const action = await prepareAction(name, input);
  return "error" in action ? { error: action.error } : action.run(seenUpdatedAt);
}
