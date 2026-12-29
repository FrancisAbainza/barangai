"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import type { UseChatHelpers } from "@ai-sdk/react";
import { useQuery } from "@tanstack/react-query";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import {
  ArrowRightIcon,
  BotIcon,
  ClipboardListIcon,
  EyeIcon,
  FileTextIcon,
  HandHeartIcon,
  LightbulbIcon,
  MegaphoneIcon,
  MessageSquareWarningIcon,
  SportShoeIcon,
  SquarePenIcon,
  StoreIcon,
  TriangleAlertIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { MotionConfig, motion, stagger, type Variants } from "motion/react";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputProvider,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  usePromptInputController,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { getMessageText } from "@/features/assistant/context/message-utils";
import { PortalActionCard, portalActionPreviewQuery } from "@/features/assistant/ui/portal-action-card";
import { VoiceInputButton } from "@/features/assistant/ui/voice-input-button";
import { Button } from "@/components/ui/button";
import {
  isPortalActionName,
  type PortalActionName,
  type PortalActionOutput,
} from "@/features/assistant/portal-actions/catalog";
import { DIALOG_SEARCH_PARAM } from "@/features/assistant/portal-dialogs";
import { isPortalHref, PORTAL_NAVIGATION_TARGETS } from "@/features/assistant/portal-navigation";
import { isRejectedReply } from "@/features/assistant/rejections";

// The part's action call, or null if it's anything else, or an action still being written.
function getActionCall(part: UIMessage["parts"][number] | undefined) {
  if (!part || !isToolUIPart(part) || (part.state !== "input-available" && part.state !== "output-available")) return null;
  const name = getToolName(part);
  if (!isPortalActionName(name)) return null;
  return { name, toolCallId: part.toolCallId, input: part.input, output: part.output as PortalActionOutput | undefined };
}

// The parts with something to show, in order: text, and the cards of actions.
function getVisibleParts(message: UIMessage) {
  return message.parts.filter((part) => (part.type === "text" ? part.text.trim() : getActionCall(part)));
}

// The forms the assistant's tools linked with details filled in, by dialog id, up to the message at
// `index`. The model's own link leaves the details out (filledFormLink in ../tools/shared/links.ts).
function getFilledFormHrefs(messages: UIMessage[], index: number) {
  const hrefs = new Map<string, string>();
  for (const part of messages.slice(0, index + 1).flatMap((message) => message.parts)) {
    if (!isToolUIPart(part) || part.state !== "output-available") continue;
    const formHref = (part.output as { formHref?: string } | undefined)?.formHref;
    const dialog = formHref && new URL(formHref, "http://localhost").searchParams.get(DIALOG_SEARCH_PARAM);
    if (dialog) hrefs.set(dialog, formHref);
  }
  return hrefs;
}

// The reply's links to portal pages (../tools/shared/links.ts) show as buttons: to a form, to
// one record on a page (a submission, business, post or project), or to the page itself, whose icon
// goes after its label ("Document Request →"). Clicking one closes the chat so the user sees the
// page. The model sometimes puts a made-up website address in front ("https://barangaymaduya.com/portal/news"),
// so that's dropped. Any other link, or one still streaming in, stays plain text: the assistant
// only links to the portal, so anything else is made up.
function AssistantLink({
  href = "",
  children,
  filledFormHrefs,
  onNavigate,
}: {
  href?: string;
  children?: ReactNode;
  filledFormHrefs: Map<string, string>;
  onNavigate: () => void;
}) {
  const url = URL.canParse(href, "http://localhost") ? new URL(href, "http://localhost") : null;
  const path = url ? url.pathname + url.search : "";
  if (url && isPortalHref(path)) {
    const isPage = Object.values(PORTAL_NAVIGATION_TARGETS).some((target) => target.href === path);
    const Icon = url.searchParams.has(DIALOG_SEARCH_PARAM) ? SquarePenIcon : isPage ? ArrowRightIcon : EyeIcon;
    return (
      <Button asChild className="my-0.5 mr-1 max-w-full align-middle" size="sm">
        <Link href={filledFormHrefs.get(url.searchParams.get(DIALOG_SEARCH_PARAM) ?? "") ?? path} onClick={onNavigate}>
          {!isPage && <Icon />}
          <span className="truncate">{children}</span>
          {isPage && <Icon />}
        </Link>
      </Button>
    );
  }
  return <span>{children}</span>;
}

// Streamdown's headings are sized for a full page, and its lists wrap under the number or bullet.
const REPLY_CLASS_NAME =
  "[&_:is(h1,h2,h3,h4,h5,h6)]:mt-4 [&_:is(h1,h2,h3,h4,h5,h6)]:mb-1 [&_:is(h1,h2,h3,h4,h5,h6)]:text-base " +
  "[&_:is(ol,ul)]:list-outside [&_:is(ol,ul)]:pl-5";

type SuggestedPrompt = { icon: LucideIcon; text: string };

// Examples of what the user can ask, shown before the first message once they ask for them. Each
// one is something the role's system prompt covers, from a plain question to opening a form. The four
// main services come first: document requests, complaints, court reservations and ayuda.
const RESIDENT_SUGGESTED_PROMPTS: SuggestedPrompt[] = [
  { icon: FileTextIcon, text: "Paano mag-request ng barangay clearance?" },
  { icon: MessageSquareWarningIcon, text: "Gusto kong mag-file ng complaint tungkol sa sirang streetlight." },
  { icon: SportShoeIcon, text: "Bakante ba ang court sa Sabado ng gabi?" },
  { icon: HandHeartIcon, text: "Kasama ba ako sa ayuda?" },
  { icon: ClipboardListIcon, text: "Ano na ang status ng mga document request ko?" },
  { icon: SquarePenIcon, text: "Mag-request ng Certificate of Residency para sa akin." },
  { icon: StoreIcon, text: "Saan ang pinakamalapit na karinderya?" },
];

const ADMIN_SUGGESTED_PROMPTS: SuggestedPrompt[] = [
  { icon: FileTextIcon, text: "Ipakita ang mga pending na document request." },
  { icon: MessageSquareWarningIcon, text: "Ilang high-priority complaints ang open?" },
  { icon: SportShoeIcon, text: "Ipakita ang mga pending na court reservation." },
  { icon: HandHeartIcon, text: "Ilan na ang naka-claim ng ayuda?" },
  { icon: ClipboardListIcon, text: "Ano ang kailangan kong asikasuhin ngayon?" },
  { icon: MegaphoneIcon, text: "Mag-draft ng announcement tungkol sa clean-up drive." },
  { icon: UsersIcon, text: "Ilan ang senior citizens sa bawat purok?" },
];

// Rendered in place of the Conversation rather than inside it, since the Conversation sticks to
// the bottom and would scroll the greeting out of view when the examples don't fit.
function ChatEmptyState({ prompts, onSelect }: { prompts: SuggestedPrompt[]; onSelect: (text: string) => void }) {
  // The examples wait behind a button: listed up front, they read as the only things the assistant can answer.
  const [showExamples, setShowExamples] = useState(false);

  return (
    <div className="-mx-6 flex-1 overflow-y-auto px-6">
      <div className="flex min-h-full flex-col justify-center gap-3 py-2">
        {showExamples ? (
          <>
            <div className="space-y-1 text-center">
              <h3 className="text-sm font-medium">Example questions</h3>
              <p className="text-sm text-muted-foreground">Tap one to ask it, or type your own question.</p>
            </div>
            <div className="flex flex-col gap-1.5">
              {prompts.map(({ icon: Icon, text }) => (
                <Button
                  className="h-auto justify-start py-1.5 text-left font-normal whitespace-normal"
                  key={text}
                  onClick={() => onSelect(text)}
                  variant="outline"
                >
                  <Icon className="text-muted-foreground" />
                  {text}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 text-center">
            <BotIcon className="size-8 text-muted-foreground" />
            <div className="space-y-1">
              <h3 className="text-sm font-medium">How can I help you today?</h3>
              <p className="text-sm text-muted-foreground">Ask a question in English or Filipino to get started.</p>
            </div>
            <Button onClick={() => setShowExamples(true)} size="sm" variant="outline">
              <LightbulbIcon />
              Show example questions
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// Each dot bobs a beat after the one before it.
const typingDotsVariants: Variants = { animate: { transition: { delayChildren: stagger(0.1) } } };
const typingDotVariants: Variants = {
  animate: { y: [0, -4, 0], transition: { duration: 1, ease: "easeInOut", repeat: Infinity } },
};

// Devices that ask for reduced motion get still dots.
function TypingIndicator() {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        animate="animate"
        className="flex w-fit items-center gap-1 rounded-full bg-muted px-4 py-3"
        role="status"
        variants={typingDotsVariants}
      >
        <span className="sr-only">The assistant is typing</span>
        {[0, 1, 2].map((dot) => (
          <motion.span className="size-2 rounded-full bg-muted-foreground" key={dot} variants={typingDotVariants} />
        ))}
      </motion.div>
    </MotionConfig>
  );
}

function PromptInputMic() {
  const { textInput } = usePromptInputController();

  return (
    <VoiceInputButton
      onTranscription={(text) => textInput.setInput(textInput.value ? `${textInput.value} ${text}` : text)}
    />
  );
}

type ChatPanelProps = Pick<UseChatHelpers<UIMessage>, "messages" | "sendMessage" | "status" | "stop"> & {
  isAdmin: boolean;
  // Whether an action the user confirmed is still being saved.
  isConfirming: boolean;
  onConfirmAction: (call: { name: PortalActionName; toolCallId: string; input: unknown; updatedAt?: Date }) => void;
  onCancelAction: (name: PortalActionName, toolCallId: string) => void;
  // Called when one of the reply's buttons is clicked, so the chat widget can get out of the way.
  onNavigate: () => void;
};

export function ChatPanel({
  messages,
  sendMessage,
  status,
  stop,
  isAdmin,
  isConfirming,
  onConfirmAction,
  onCancelAction,
  onNavigate,
}: ChatPanelProps) {
  const isResponding = status === "submitted" || status === "streaming";

  // The typing indicator shows while the reply has no text coming in: before its first word and
  // while a tool runs between steps. The stream also ends at a call the browser answers
  // (assistant-widget.tsx), so it shows while the location or an action's card is loading too.
  const lastMessage = messages.at(-1);
  const lastPart = lastMessage?.role === "assistant" ? lastMessage.parts.at(-1) : undefined;
  const isGettingLocation =
    lastPart?.type === "tool-getUserLocation" && isToolUIPart(lastPart) && lastPart.state === "input-available";
  const lastAction = getActionCall(lastPart);
  const { data: lastPreview } = useQuery({
    ...portalActionPreviewQuery(lastAction?.toolCallId ?? "", lastAction?.name ?? "", lastAction?.input),
    enabled: false,
  });
  const isWaitingForUser = !!lastAction && !lastAction.output && !!lastPreview && "preview" in lastPreview;
  const isLoadingCard = !!lastAction && !lastAction.output && !lastPreview;
  const isTyping =
    (isResponding && lastPart?.type !== "text" && !isWaitingForUser) || isGettingLocation || isLoadingCard;

  const handleSubmit = (message: PromptInputMessage) => {
    if (!message.text.trim()) return;
    sendMessage(message);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {messages.length === 0 ? (
        <ChatEmptyState
          onSelect={(text) => sendMessage({ text })}
          prompts={isAdmin ? ADMIN_SUGGESTED_PROMPTS : RESIDENT_SUGGESTED_PROMPTS}
        />
      ) : (
        <Conversation className="-mx-6 flex-1 px-6">
          <ConversationContent>
            {messages.map((message, messageIndex) => {
              const parts = getVisibleParts(message);
              // A reply that has only called tools so far has nothing to show. The typing indicator stands in for it.
              if (parts.length === 0) return null;

              if (isRejectedReply(message)) {
                return (
                  <Message from="assistant" key={message.id}>
                    <div className="flex gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
                      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
                      <div className="space-y-1">
                        <p className="font-medium">Message not accepted</p>
                        <p className="text-muted-foreground">{getMessageText(message)}</p>
                      </div>
                    </div>
                  </Message>
                );
              }

              const filledFormHrefs = getFilledFormHrefs(messages, messageIndex);
              return (
                <Message from={message.role} key={message.id}>
                  {parts.map((part, index) => {
                    const action = getActionCall(part);
                    if (action) {
                      const { name, toolCallId, input } = action;
                      return (
                        <PortalActionCard
                          {...action}
                          isConfirming={isConfirming}
                          key={toolCallId}
                          onCancel={() => onCancelAction(name, toolCallId)}
                          onConfirm={({ fields, updatedAt }) =>
                            onConfirmAction({
                              name,
                              toolCallId,
                              input: { ...(input as Record<string, unknown>), ...fields },
                              updatedAt,
                            })
                          }
                        />
                      );
                    }
                    return (
                      part.type === "text" && (
                        <MessageContent key={index}>
                          <MessageResponse
                            className={REPLY_CLASS_NAME}
                            components={{
                              a: ({ href, children }) => (
                                <AssistantLink filledFormHrefs={filledFormHrefs} href={href} onNavigate={onNavigate}>
                                  {children}
                                </AssistantLink>
                              ),
                            }}
                          >
                            {part.text}
                          </MessageResponse>
                        </MessageContent>
                      )
                    );
                  })}
                </Message>
              );
            })}
            {isTyping && (
              <Message from="assistant">
                <TypingIndicator />
              </Message>
            )}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>
      )}

      <PromptInputProvider>
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea placeholder="Ask or request something..." />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              <PromptInputMic />
            </PromptInputTools>
            <PromptInputSubmit disabled={isConfirming} onStop={stop} status={status} />
          </PromptInputFooter>
        </PromptInput>
      </PromptInputProvider>
    </div>
  );
}
