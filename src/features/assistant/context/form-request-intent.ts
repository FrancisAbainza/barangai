import type { UIMessage } from "ai";
import { PORTAL_DIALOG_TARGETS, type PortalDialogTargetId } from "@/features/assistant/portal-dialogs";
import { getMessageText } from "@/features/assistant/context/message-utils";

const FORM_REQUEST_PATTERNS: [PortalDialogTargetId, RegExp][] = [
  ["report-complaint", /\b(?:complaints?|reklamo|ireklamo|magreklamo|blotter|street ?lights?)\b/i],
  ["clearance-request", /\bclearances?\b/i],
  ["residency-request", /\b(?:residency|certificate of residency)\b/i],
  ["no-objection-request", /\bno objection\b/i],
  ["indigency-request", /\bindigency\b/i],
  ["solo-parent-request", /\bsolo parent\b/i],
  ["medical-assistance-request", /\b(?:medical|laboratory|lab assistance)\b/i],
  ["additional-transactions-request", /\b(?:tel net tower|fiber optic cable)\b/i],
  ["submit-business", /\bbusiness(?:es)?\b/i],
  ["create-news", /\b(?:news|announcement)\b/i],
  ["create-transparency-project", /\btransparency project\b/i],
  ["add-barangay-official", /\b(?:barangay official|kagawad|kapitan)\b/i],
  ["add-sk-official", /\b(?:sk official|sangguniang kabataan)\b/i],
];

const FORM_ACTION_PATTERN =
  /\b(?:file|submit|request|apply|create|post|add|reserve|book|fill(?:\s+(?:in|out))?|pa[- ]?(?:request|file)|mag[- ]?(?:file|request|submit|apply|post|add|reserve)|magreklamo|ireklamo)\b/i;

export function shouldPrioritizeFormLink(messages: UIMessage[], isAdmin: boolean): boolean {
  const lastUserMessage = messages.findLast((message) => message.role === "user");
  if (!lastUserMessage) return false;

  const text = getMessageText(lastUserMessage);
  if (/\b(?:page|navigate|go to|saan makikita)\b/i.test(text)) return false;
  if (!FORM_ACTION_PATTERN.test(text) && !/\bform\b/i.test(text)) return false;

  const audience = isAdmin ? "admin" : "resident";
  return FORM_REQUEST_PATTERNS.some(([form, pattern]) => {
    const formAudience = PORTAL_DIALOG_TARGETS[form].audience;
    return (formAudience === "all" || formAudience === audience) && pattern.test(text);
  });
}
