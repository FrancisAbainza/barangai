import type { JSONValue } from "ai";
import { getPortalDialogHref, type PortalDialogTargetId } from "@/features/assistant/portal-dialogs";

// The assistant points the user to portal pages with markdown links in its reply, and the chat panel
// shows each one as a button (features/assistant/ui/chat-panel.tsx). Tools give the model ready
// links to copy, made with this, rather than ids it would have to build links from.
export function markdownLink(label: string, href: string): string {
  // A "]" in a title would end the link text early.
  return `[${label.replace(/[[\]]/g, "\\$&")}](${href})`;
}

// A form's link with details filled in. The model garbled the long encoded values when it copied them
// (3 of 10 links for a broken streetlight), so its link has none, and the chat panel swaps in `formHref`.
export function filledFormLink(label: string, form: PortalDialogTargetId, values: Record<string, unknown>) {
  return { link: markdownLink(label, getPortalDialogHref(form)), formHref: getPortalDialogHref(form, values) };
}

// What the model sees of a result that has a filledFormLink.
export function withoutFormHref(output: object) {
  const forModel = Object.fromEntries(Object.entries(output).filter(([key]) => key !== "formHref"));
  return { type: "json" as const, value: forModel as JSONValue };
}
