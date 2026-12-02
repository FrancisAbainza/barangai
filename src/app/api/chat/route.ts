import type { UIMessage } from "ai";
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

  const { messages }: { messages: UIMessage[] } = await req.json();

  return streamAssistantReply({ messages, userId, isAdmin, isSuperAdmin });
}
