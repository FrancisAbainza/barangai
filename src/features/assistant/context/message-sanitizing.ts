import type { UIMessage } from "ai";
import { getMessageText } from "@/features/assistant/context/message-utils";
import { isRejectedReply } from "@/features/assistant/rejections";

// Characters nobody can see: control characters except tab and line breaks, zero-width and
// text-direction marks, and Unicode tags. They can split a word to hide it from the screening, or carry
// hidden instructions in text pasted from elsewhere.
const INVISIBLE_CHARACTERS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u{E0000}-\u{E007F}]/gu;

function sanitizeText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    // Turns look-alikes such as fullwidth and math letters into plain ones.
    .normalize("NFKC")
    .replace(INVISIBLE_CHARACTERS, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// The browser sends the whole conversation, so nothing in it is trusted. Keeps only the user's and the
// assistant's messages, so a request can't add its own system instructions, and only the text of the
// user's, since a file would skip the screening. Rejected messages are left out with their replies, so
// they can't affect later answers.
export function sanitizeMessages(messages: UIMessage[]): UIMessage[] {
  return messages
    .filter(
      (message, index) =>
        (message.role === "assistant" && !isRejectedReply(message)) ||
        (message.role === "user" && !isRejectedReply(messages[index + 1])),
    )
    .map((message) =>
      message.role === "user"
        ? { ...message, parts: [{ type: "text", text: sanitizeText(getMessageText(message)) }] }
        : message,
    );
}
