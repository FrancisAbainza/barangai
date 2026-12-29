import type { UIMessage } from "ai";

// Why a message is turned down before the assistant reads it. Safe for the client.
export const REJECTION_REASONS = ["abusive", "profane", "sexual", "harmful", "manipulation", "unrelated", "too-long", "empty"] as const;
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
  profane: {
    English:
      "I can't respond to messages with swear words. Please send it again without them, and I'll gladly help with your barangay concern.",
    Filipino:
      "Hindi ko masasagot ang mensaheng may mura. Pakiulit po ito nang walang mura, at ikalulugod kong tumulong sa inyong concern sa barangay.",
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
  unrelated: {
    English:
      "I can only help with Barangay Maduya, this portal, and general questions about barangays. You can ask me about document requests, complaints, court reservations or announcements.",
    Filipino:
      "Mga tanong lang tungkol sa Barangay Maduya, sa portal na ito at sa mga barangay ang matutulungan ko. Maaari kayong magtanong tungkol sa document request, reklamo, court reservation o mga anunsyo.",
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

function getRejectionReason(message: UIMessage | undefined): RejectionReason | undefined {
  if (message?.role !== "assistant") return undefined;
  return (message.metadata as { rejected?: RejectionReason } | undefined)?.rejected;
}

export function isRejectedReply(message: UIMessage | undefined): boolean {
  return !!getRejectionReason(message);
}

// An off-topic question isn't misuse, so its reply looks like any other instead of a warning.
export function showsAsWarning(message: UIMessage): boolean {
  return isRejectedReply(message) && getRejectionReason(message) !== "unrelated";
}
