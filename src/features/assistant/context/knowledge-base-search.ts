import { embed, generateText, type UIMessage } from "ai";
import { and, cosineDistance, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { openai } from "@ai-sdk/openai";
import { db } from "@/db/config";
import { knowledgeBaseChunksTable, knowledgeBaseDocumentsTable } from "@/db/schema";
import {
  KNOWLEDGE_BASE_EMBEDDING_MODEL,
  KNOWLEDGE_BASE_NEIGHBORS_OF,
  KNOWLEDGE_BASE_TOP_K,
  MAX_KNOWLEDGE_BASE_CONTEXT_CHARS,
} from "@/features/assistant/context/knowledge-base";
import { getMessageText } from "@/features/assistant/context/message-utils";
import { textModel, textModelOptions } from "@/lib/openai";

// Server-only: imports the DB. Finds the knowledge base excerpts the chat route puts in the system prompt.

// The messages before the user's latest one that the search query is written from, so a follow-up
// like "eh yung soft copy?" still finds excerpts about what it refers to.
const SEARCH_QUERY_EARLIER_MESSAGES = 4;

// The knowledge base is in English, so the excerpts are matched against an English search query
// written from the conversation, not the user's message as is. As is, "Meron mga resident na
// nag-request. So ang tanong ko is, ano yung gagawin ko as an admin para maprocess yung request nila
// using this portal?" ranked the manual's excerpt with the steps 16th of 74, and the model only sees
// the top few, so it answered with "go to the Document Request page". The query leaves out
// "Barangay Maduya" and "portal": every excerpt has them, so with them in, "How to process resident
// requests as an admin in the Barangay Maduya Portal?" matched the manual's introduction instead.
// The prompt says "an admin" for the same reason: "a barangay admin" got copied into the query.
async function writeSearchQuery(conversation: UIMessage[], isAdmin: boolean, openPage?: string): Promise<string> {
  const transcript = conversation
    .map((message) => `${message.role === "user" ? "User" : "Assistant"}: ${getMessageText(message)}`)
    .join("\n\n");

  const { text } = await generateText({
    model: textModel,
    providerOptions: { openai: textModelOptions },
    system: `You write search queries for a barangay's knowledge base: its portal manual and other documents its admins uploaded. Given a conversation, write one short English query for relevant policies, history, services, requirements, or procedures, or return an empty string if none is needed.
- Write it as a plain question that says who does what, e.g. "How does a resident cancel a pending court reservation?", not a list of keywords.
- Translate the user's question from any language into English while preserving its meaning.
- Use the earlier messages only to work out what the last one refers to.
- Return an empty string for greetings, thanks, unrelated requests, or questions answered by live database tools (current officials, settings, fees, businesses, announcements, submissions, ayuda programs, notifications, accounts, resident counts or availability), and when the user only wants something done now or a text written (approve DR-12, post this announcement, cancel my request, "yes", "write a reply"). For mixed requests, search only for the policy or procedure part.
- When the user asks why something was refused, rejected or changed, didn't work or can't be found, always write a query for the possible reasons, e.g. "Why does the form refuse a resident's GCash receipt?".
- When the user asks what something on the screen is or does, such as a button, card, tab, badge or section, ask how it works, with the name of its page if they gave it, e.g. "How does the Map tab on the Complaint page work?". For a whole page, just ask what's on it, e.g. "What is on the Transparency page?".
- Name the specific feature and what the user wants to do with it, in the portal's terms where they apply: Document Request, Barangay Clearance, Certificate of Residency, Certificate of No Objection, Certificate of Indigency, Solo Parent Certification, Medical / Lab Assistance, Additional Transactions, Tel Net Tower, Fiber Optic Cable, Pickup at Barangay Hall, Online Soft Copy, Complaint, blotter, Court Reservation, refund, Community Hub business, Ayuda Distribution, ayuda program, masterlist, stub, beneficiary, RBIM (Registry of Barangay Inhabitants and Migrants), resident verification, News & Announcements, Transparency project, Resident Credentials, Notifications, Submission Info, review queue, Analytics, How-To Guide, Barangay Settings, User Management, Audit Logs, AI Assistant, Knowledge Base. When the user says "request" without saying what kind, write "document request".
- Don't turn a question about the barangay itself, such as its rules, fees, requirements, programs or services, into one about using the portal.
- Leave out "Barangay Maduya" and "portal": every part of the manual mentions them.
The user is signed in as ${isAdmin ? "an admin, so a question about requests, complaints, reservations or businesses is about reviewing and processing residents' submissions, not submitting one" : "a resident"}. ${
      openPage
        ? `They have the ${openPage} page open. Name it in the query when they say "this page" or "here", or ask about a button or section that could be on it without naming a page. Otherwise ignore it. `
        : ""
    }Reply with the query only.`,
    prompt: transcript,
  });

  return text.trim();
}

async function searchKnowledgeBase(query: string): Promise<string | null> {
  const { embedding: queryEmbedding } = await embed({
    model: openai.embedding(KNOWLEDGE_BASE_EMBEDDING_MODEL),
    value: query,
  });

  // Ranking happens in Postgres via pgvector rather than pulling every chunk's
  // embedding over the wire and scoring it in memory.
  const similarity = sql<number>`1 - (${cosineDistance(knowledgeBaseChunksTable.embedding, queryEmbedding)})`;

  const columns = {
    documentId: knowledgeBaseChunksTable.documentId,
    chunkIndex: knowledgeBaseChunksTable.chunkIndex,
    content: knowledgeBaseChunksTable.content,
    fileName: knowledgeBaseDocumentsTable.fileName,
  };

  // Every uploaded document's chunks are ranked together.
  const matches = await db
    .select({ ...columns, similarity })
    .from(knowledgeBaseChunksTable)
    .innerJoin(knowledgeBaseDocumentsTable, eq(knowledgeBaseChunksTable.documentId, knowledgeBaseDocumentsTable.id))
    .where(gt(similarity, 0.2))
    .orderBy(desc(similarity))
    .limit(KNOWLEDGE_BASE_TOP_K);

  if (matches.length === 0) return null;

  // Chunks are cut by length, so a section's steps can be in the chunk before or after the one that
  // matched: "release ayuda to a representative" matched the end of that section but not its steps.
  const neighbors = await db
    .select(columns)
    .from(knowledgeBaseChunksTable)
    .innerJoin(knowledgeBaseDocumentsTable, eq(knowledgeBaseChunksTable.documentId, knowledgeBaseDocumentsTable.id))
    .where(
      or(
        ...matches
          .slice(0, KNOWLEDGE_BASE_NEIGHBORS_OF)
          .map(({ documentId, chunkIndex }) =>
            and(
              eq(knowledgeBaseChunksTable.documentId, documentId),
              inArray(knowledgeBaseChunksTable.chunkIndex, [chunkIndex - 1, chunkIndex + 1])
            )
          )
      )
    );

  const keyOf = (documentId: number, chunkIndex: number) => `${documentId}:${chunkIndex}`;
  const chunks = new Map([...neighbors, ...matches].map((chunk) => [keyOf(chunk.documentId, chunk.chunkIndex), chunk]));

  // Best match first, with the chunks next to each other in a document joined into one excerpt.
  // Repeated passages are dropped and the total size is capped so the excerpts can't crowd out the
  // conversation. Source labels keep conflicting documents distinguishable.
  const seen = new Set<string>();
  const excerpts: string[] = [];
  let totalChars = 0;
  for (const { documentId, chunkIndex, fileName } of matches) {
    let index = chunkIndex;
    while (chunks.has(keyOf(documentId, index - 1))) index--;

    const passages: string[] = [];
    for (let chunk = chunks.get(keyOf(documentId, index)); chunk; chunk = chunks.get(keyOf(documentId, ++index))) {
      chunks.delete(keyOf(documentId, index));
      const normalized = chunk.content.replace(/\s+/g, " ").trim().toLocaleLowerCase();
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      passages.push(chunk.content);
    }
    if (passages.length === 0) continue;

    const label = `[Excerpt ${excerpts.length + 1}, from "${fileName}"]\n`;
    const remaining = MAX_KNOWLEDGE_BASE_CONTEXT_CHARS - totalChars - label.length;
    if (remaining <= 0) break;
    const content = passages.join("\n").slice(0, remaining).trimEnd();
    excerpts.push(`${label}${content}`);
    totalChars += label.length + content.length + 2;
  }
  return excerpts.length ? excerpts.join("\n\n") : null;
}

export async function getRelevantContext(messages: UIMessage[], isAdmin: boolean, openPage?: string): Promise<string | null> {
  const lastUserIndex = messages.findLastIndex((message) => message.role === "user");
  if (lastUserIndex === -1 || !getMessageText(messages[lastUserIndex])) return null;

  const conversation = messages
    .slice(Math.max(0, lastUserIndex - SEARCH_QUERY_EARLIER_MESSAGES), lastUserIndex + 1)
    .filter((message) => getMessageText(message));

  // The manual has an admin section for each service, so an admin's query says so even when the model
  // leaves it out: "eh pag online soft copy, paano ko ibibigay sa kanila?" came back as "Online Soft
  // Copy distribution process" and matched how residents receive one.
  const query = await writeSearchQuery(conversation, isAdmin, openPage);
  if (!query) return null;
  return searchKnowledgeBase(isAdmin ? `Admin: ${query}` : query);
}
