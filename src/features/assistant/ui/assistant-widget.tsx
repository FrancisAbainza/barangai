"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import { useChat } from "@ai-sdk/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  DefaultChatTransport,
  getToolName,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithToolCalls,
  type UIMessage,
} from "ai";
import { BotIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { confirmPortalAction } from "@/features/assistant/actions/portal-actions";
import {
  isPortalActionName,
  PORTAL_ACTIONS,
  type PortalActionName,
  type PortalActionOutput,
} from "@/features/assistant/portal-actions/catalog";
import { ChatPanel } from "@/features/assistant/ui/chat-panel";
import { portalActionPreviewQuery } from "@/features/assistant/ui/portal-action-card";
import { getCurrentLocation } from "@/lib/geolocation";
import { isAdminRole } from "@/lib/roles";
import { deleteRemovedFiles } from "@/lib/storage";

// Some browsers never answer when the permission prompt is closed without a choice, and a GPS fix
// can take a while. Past this, the assistant is told the location isn't available and replies anyway.
const LOCATION_TIMEOUT_MS = 30_000;

function getLocationForAssistant() {
  return Promise.race([
    getCurrentLocation(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Timed out waiting for the user's location.")), LOCATION_TIMEOUT_MS),
    ),
  ]);
}

// With each request, the page the user has open, so they can ask about "this page" or a button on it.
const transport = new DefaultChatTransport<UIMessage>({ body: () => ({ path: window.location.pathname }) });

// True once the browser has answered the call that ended the last response, so the chat goes back to
// the server and the assistant carries on: with the user's location, or with how an action went. Not
// when the user cancelled the action, since the card already says so.
function hasAnsweredToolCall({ messages }: { messages: UIMessage[] }) {
  const parts = messages.at(-1)?.parts ?? [];
  const lastStep = parts.slice(parts.findLastIndex((part) => part.type === "step-start") + 1);
  return (
    lastAssistantMessageIsCompleteWithToolCalls({ messages }) &&
    lastStep.some(
      (part) =>
        isToolUIPart(part) &&
        (part.type === "tool-getUserLocation" ||
          (isPortalActionName(getToolName(part)) &&
            (part.output as PortalActionOutput | undefined)?.outcome !== "cancelled")),
    )
  );
}

// Sending a message instead of answering a card leaves its action undone, and the assistant has to know.
function closeUnansweredActions(messages: UIMessage[]): UIMessage[] {
  const output: PortalActionOutput = {
    outcome: "cancelled",
    message:
      "They sent the next message instead of tapping the card. If it agrees to the action or changes a detail, call the tool again.",
  };
  return messages.map((message) => ({
    ...message,
    parts: message.parts.map((part) =>
      isToolUIPart(part) && part.state === "input-available" && isPortalActionName(getToolName(part))
        ? ({ ...part, state: "output-available", output } as UIMessage["parts"][number])
        : part,
    ),
  }));
}

type PortalActionCall = {
  toolCallId: string;
  name: PortalActionName;
  input: unknown;
  // When the record the card showed was last changed.
  updatedAt?: Date;
};

export function AiAssistantWidget() {
  const { user } = useUser();
  const isAdmin = isAdminRole(user?.publicMetadata?.role as string | undefined);

  // Controlled (rather than left to DialogTrigger) so clicking a navigation or form
  // button in the chat can close the widget and let the user see the page.
  const [open, setOpen] = useState(false);

  // Lifted above the Dialog (which unmounts its content on close) so chat
  // history survives closing/reopening — it only resets on refresh/navigation.
  const queryClient = useQueryClient();
  const { messages, setMessages, sendMessage, status, stop, addToolOutput } = useChat({
    transport,
    onError: (error) => toast.error(error.message || "Something went wrong."),
    // getUserLocation and the actions are answered here rather than on the server (see
    // ../tools/shared/get-user-location.ts and ../tools/shared/portal-actions.ts).
    // Not awaited: the stream waits for onToolCall, and addToolOutput waits for the stream.
    onToolCall: ({ toolCall }) => {
      const { toolCallId, toolName, input } = toolCall;
      if (isPortalActionName(toolName)) {
        // The card shows once this has loaded. If the action isn't possible, the assistant is told why.
        queryClient.fetchQuery(portalActionPreviewQuery(toolCallId, toolName, input)).then(
          (result) => {
            if ("error" in result) answerAction(toolName, toolCallId, { outcome: "failed", message: result.error });
          },
          () => answerAction(toolName, toolCallId, { outcome: "failed", message: "Something went wrong while checking it." }),
        );
        return;
      }
      if (toolName !== "getUserLocation") return;
      getLocationForAssistant().then(
        (location) => addToolOutput({ tool: "getUserLocation", toolCallId, output: location }),
        (error: Error) =>
          addToolOutput({ tool: "getUserLocation", toolCallId, state: "output-error", errorText: error.message }),
      );
    },
    sendAutomaticallyWhen: hasAnsweredToolCall,
  });

  function answerAction(tool: PortalActionName, toolCallId: string, output: PortalActionOutput) {
    void addToolOutput({ tool, toolCallId, output });
  }

  // Here rather than in the card, so it finishes even if the user closes the chat.
  const { mutate: confirmAction, isPending: isConfirming } = useMutation({
    mutationFn: ({ name, input, updatedAt }: PortalActionCall) => confirmPortalAction(name, input, updatedAt),
    onSuccess: (result, { name, toolCallId }) => {
      if ("error" in result) {
        answerAction(name, toolCallId, { outcome: "failed", message: result.error });
        return;
      }
      if (result.unusedFiles?.length) void deleteRemovedFiles(result.unusedFiles, []);
      for (const queryKey of PORTAL_ACTIONS[name].queryKeys) void queryClient.invalidateQueries({ queryKey: [queryKey] });
      answerAction(name, toolCallId, { outcome: "done", message: result.message });
    },
    // The connection may have dropped after it was saved.
    onError: (_error, { name, toolCallId }) =>
      answerAction(name, toolCallId, {
        outcome: "failed",
        message:
          "Something went wrong, and it isn't certain whether it was saved. Don't call the tool again. Tell the user to check its page first.",
      }),
  });

  const handleSend: typeof sendMessage = (...args) => {
    setMessages(closeUnansweredActions);
    return sendMessage(...args);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          aria-label="Open AI Assistant"
          className="fixed bottom-6 right-6 z-40 size-14 rounded-full shadow-lg"
          size="icon-lg"
        >
          <BotIcon className="size-7" />
        </Button>
      </DialogTrigger>
      <DialogContent className="flex h-[70vh] max-h-160 flex-col gap-4 sm:max-w-lg">
        <DialogHeader className="flex-row items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary">
            <BotIcon className="size-5 text-primary-foreground" />
          </div>
          <div className="pr-8">
            <DialogTitle>AI Assistant</DialogTitle>
            <DialogDescription>
              Ask a question, or let it do something for you.
            </DialogDescription>
          </div>
        </DialogHeader>

        <ChatPanel
          messages={messages}
          sendMessage={handleSend}
          status={status}
          stop={stop}
          isAdmin={isAdmin}
          isConfirming={isConfirming}
          onCancelAction={(name, toolCallId) =>
            answerAction(name, toolCallId, { outcome: "cancelled", message: "They tapped Not Now." })
          }
          onConfirmAction={confirmAction}
          onNavigate={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
