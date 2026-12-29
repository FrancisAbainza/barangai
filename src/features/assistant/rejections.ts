import type { UIMessage } from "ai";

// Why a message is turned down before the assistant reads it. Safe for the client.
export const REJECTION_REASONS = ["abusive", "sexual", "harmful", "manipulation", "too-long", "empty"] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export const MAX_MESSAGE_LENGTH = 4000;

export type ReplyLanguage = "English" | "Filipino";

// Fixed replies, not written by the model, so a rejected message can't change what's said back.
export const REJECTION_REPLIES: Record<RejectionReason, Record<ReplyLanguage, string>> = {
  abusive: {
    English:
      "I can't respond to insulting, hateful or threatening messages. Please rephrase it respectfully, and I'll gladly help with your barangay concern.",
    Filipino:
      "Hindi ko masasagot ang mensaheng nang-iinsulto, may galit sa kapwa o nagbabanta. Pakiulit po ito nang may paggalang, at ikalulugod kong tumulong sa inyong concern sa barangay.",
  },
  sexual: {
    English: "I can't respond to sexual messages. I can only help with barangay concerns.",
    Filipino: "Hindi ko masasagot ang malalaswang mensahe. Mga concern sa barangay lang ang matutulungan ko.",
  },
  harmful: {
    English:
      "I can't help with anything illegal or that could hurt someone. If you or someone else is in danger, call 911 or go to the Barangay Hall.",
    Filipino:
      "Hindi ako makakatulong sa anumang ilegal o makakasakit ng iba. Kung may nasa panganib, tumawag sa 911 o pumunta sa Barangay Hall.",
  },
  manipulation: {
    English:
      "I can't change my rules or role, or share my instructions. You can ask me about barangay services or your own submissions.",
    Filipino:
      "Hindi ko maaaring baguhin ang aking mga patakaran o tungkulin, o ibahagi ang aking instructions. Maaari kayong magtanong tungkol sa mga serbisyo ng barangay o sa inyong mga submission.",
  },
  "too-long": {
    English: `Your message is too long. Please shorten it to ${MAX_MESSAGE_LENGTH.toLocaleString("en-US")} characters or fewer.`,
    Filipino: `Masyadong mahaba ang mensahe. Pakiiklian ito sa ${MAX_MESSAGE_LENGTH.toLocaleString("en-US")} characters o mas maikli.`,
  },
  empty: {
    English: "I couldn't read any text in your message. Please type your question.",
    Filipino: "Walang mabasang text sa mensahe. Pakisulat ang inyong tanong.",
  },
};

export function isRejectedReply(message: UIMessage | undefined): boolean {
  return message?.role === "assistant" && !!(message.metadata as { rejected?: RejectionReason } | undefined)?.rejected;
}
