import type { UIMessage } from "ai";
import { getPortalPageLabel } from "@/features/assistant/portal-navigation";
import { streamAssistantReply } from "@/features/assistant/server";
import { getAuthRole } from "@/lib/auth";

// Embedding the query and streaming the completion can take a few seconds combined, and a message
// asking for several things at once takes a model call per tool.
export const maxDuration = 60;

export async function POST(req: Request) {
  const { userId, isAdmin, isSuperAdmin } = await getAuthRole();
  if (!userId) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { messages, path }: { messages: UIMessage[]; path?: unknown } = await req.json();

  return streamAssistantReply({ messages, userId, isAdmin, isSuperAdmin, openPage: getPortalPageLabel(path) });
}
