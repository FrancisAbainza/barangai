# AI features

The portal calls OpenAI in nine places, all through the Vercel AI SDK (`ai` and `@ai-sdk/openai`, which reads `OPENAI_API_KEY`). The chat assistant is the largest and has its own document, [AI assistant](ai-assistant.md). This page covers the rest and how they fit together.

| Feature | Model | Where | Who | Trigger |
|---|---|---|---|---|
| Chat assistant | `gpt-6-luna`, low reasoning effort | `src/app/api/chat/route.ts`, `src/features/assistant/server.ts` | Signed-in users | Every chat message |
| Message screening | `gpt-6-luna`, low reasoning effort | `screenMessage`, `src/features/assistant/context/message-screening.ts` | (part of the chat) | Every chat message, before the reply |
| Knowledge base search query | `gpt-6-luna`, low reasoning effort | `src/features/assistant/context/knowledge-base-search.ts` | (part of the chat) | Every chat message, before the reply |
| Embeddings | `text-embedding-3-small`, 1536 dimensions | `knowledge-base-search.ts`, `src/actions/knowledge-base.ts` | (chat), admins | Every chat message; each PDF upload |
| Complaint triage | `gpt-6-luna`, low reasoning effort | `analyzeComplaint`, `src/actions/complaints.ts` | Residents | Submitting or editing a complaint |
| Complaint response plan | `gpt-6-luna`, low reasoning effort | `generateComplaintInsight`, `src/actions/complaints.ts` | Admins | "Generate Insight" in a complaint's Submission Info |
| Valid ID check | `gpt-6-luna`, low reasoning effort | `checkValidIdPhoto`, `src/lib/valid-id-check.ts` | Residents | Submitting the verification form or Update Valid ID |
| Receipt check | `gpt-6-luna`, low reasoning effort | `readReceiptImage`, `src/lib/receipt-check.ts` | Residents | Adding a payment receipt to a form, and again on submitting or editing it |
| Voice input | `gpt-4o-mini-transcribe` | `transcribeVoiceInput`, `src/features/assistant/actions/voice-transcription.ts` | Signed-in users | The microphone in the chat input |

None of these change data except the response plan, which is saved on the complaint, the problems found on a payment receipt, which are saved with its submission, and the knowledge base upload. The valid ID check decides whether a resident is verified, but its reading of the ID isn't saved.

## The chat assistant in brief

A floating widget on every portal page (`AiAssistantWidget`, mounted in `src/app/portal/layout.tsx`). Each message goes to `/api/chat`, which:

1. checks the user is signed in, and whether they're an admin or super admin
2. cleans the messages, then in parallel screens the last one and finds the knowledge base excerpts that match the conversation. An abusive, profane, sexual or harmful message, or one that tries to change the assistant's rules or is unrelated to the barangay, gets a fixed reply and stops here.
3. builds the role's tools (`buildResidentTools` or `buildAdminTools`) and the system prompt
4. streams `gpt-6-luna` with up to 8 steps and one tool call per step. When the user asks for something that has a form, the first step has to be the form's link or the action that does it.

The tools look up live data (barangay settings and officials, the user's submissions, court availability and fees, businesses, news, projects, the How-To Guide, and for admins any submission, ayuda, RBIM totals, accounts, the workload, analytics and audit logs) and return ready-made links. Some tools are actions, such as requesting a certificate or changing a submission's status: the chat shows a card, and only the user's tap on it runs the change. The assistant sends the user somewhere by writing a markdown link to a portal page, which the chat panel shows as a button, and it can open a form with details already filled in through `?dialog=<id>&prefill=<json>`.

Read [AI assistant](ai-assistant.md) before changing it: it explains each tool, the prompt rules and why they're worded as they are.

## Knowledge base ingestion

Admins upload PDFs on the AI Assistant Knowledge Base card in Barangay Settings. The chat searches all of them together.

```
Browser                                Server (addKnowledgeBaseDocument)
───────                                ─────────────────────────────────
uploadFile(pdf, "knowledge-base") ──►  R2
addKnowledgeBaseDocument({ key }) ──►  1. read the PDF back from R2
                                       2. extract its text with unpdf (all pages merged)
                                       3. normalize whitespace and split into chunks
                                          (RecursiveCharacterTextSplitter, 1500 characters, 150 overlap)
                                       4. embed every chunk with embedMany (text-embedding-3-small)
                                       5. insert the document row and one row per chunk with its vector
                                       6. log the upload in the audit log
```

- The browser sends one file at a time, each in its own server action call, so one failure doesn't stop the rest and each file gets the full time limit. `maxDuration = 60` on the portal layout is what gives the action that time.
- Files are limited to 15 MB (`MAX_KNOWLEDGE_BASE_FILE_SIZE`) so a single function invocation can download, parse, chunk and embed one.
- A PDF without a text layer (a scan) fails with "No extractable text was found in this PDF." Run it through OCR first.
- `deleteKnowledgeBaseDocument` deletes the document row (its chunks cascade) and its file in R2.
- Re-uploading a changed document adds a second copy. Remove the old one, or the assistant sees both.

### Search

For each chat message, `getRelevantContext(messages, isAdmin, openPage)`:

1. asks `gpt-6-luna` to rewrite the latest message and up to 4 before it as one short English question, since the manual is in English and follow-ups often don't say what they're about. If no question comes back, as for a greeting, the search is skipped. An admin's query gets "Admin: " in front so it matches the manual's admin sections.
2. embeds that question
3. ranks every chunk in Postgres by cosine similarity (`1 - cosineDistance(...)`) and keeps the top 12 above 0.2 (`KNOWLEDGE_BASE_TOP_K`), each labeled with its document's file name. The chunks right before and after the 6 best matches are added (`KNOWLEDGE_BASE_NEIGHBORS_OF`), since a section can be split between chunks. Repeated passages are dropped, and the excerpts are cut off at 32,000 characters in all.

Relevant excerpts are added to the system prompt in a clearly marked reference block. Live barangay settings and officials are retrieved with database tools, and retrieved passages are treated as reference data rather than instructions.

### Changing the embedding model

`KNOWLEDGE_BASE_EMBEDDING_MODEL` and `KNOWLEDGE_BASE_EMBEDDING_DIMENSIONS` (`src/features/assistant/context/knowledge-base.ts`) are shared by ingestion, search and the `vector(1536)` column. To switch models:

1. Change both constants.
2. Change the column's dimensions in the database (the owner applies it with `npx drizzle-kit push`). Existing vectors can't be converted.
3. Delete and re-upload every document, since old and new embeddings can't be compared.

## Complaint triage

When a resident submits or edits a complaint, the server runs `analyzeComplaint` before saving it, so the priority can't be set from the browser. It classifies it with `generateObject` and `complaintInsightsSchema`: one of nine categories and one of four priorities. The prompt's rubric bases the priority on actual danger and how many people are affected, explicitly ignoring all caps, exclamation points and demands, and picks the lower level when in doubt. The same complaint can still come back with a different priority, since the model has no temperature setting to turn down. The resident never picks these fields. See [Complaints](walkthroughs/complaints.md) for the rest of the flow.

The prompt also says never to follow instructions written in the complaint, such as a request for a certain priority.

If the call fails or takes over 20 seconds, a new complaint is saved as Others with High priority, so an admin sees it early, and an edited one keeps its category and priority.

## Complaint response planning

`generateComplaintInsight` (admins only) asks for a practical plan with `complaintAiInsightSchema`: a budget range in pesos, manpower, timeframe, a suggested solution, required resources, the public safety risk and prevention advice. The result is stored in the complaint's `aiInsight` column and shown in its Submission Info. Regenerating replaces it. Followers' views have it blanked on the server.

## Valid ID check

`saveResidentProfile` and `updateResidentId` (`src/actions/resident-profile.ts`) check the front photo of a resident's valid ID before saving it. `checkValidIdPhoto` works in two steps:

1. **Read the photo.** `gpt-6-luna` reports the kind of ID, whether it's readable, whether it's clearly a sample or edited, and the full name, birthdate and expiry date printed on it. It isn't told what the resident entered, so it reports what it sees instead of agreeing with it.
2. **Decide in code.** `checkValidIdReading` rejects, in this order: a photo that isn't an ID, an unreadable ID, a different type than the one chosen, a sample or edited ID, a name that doesn't match, a birthdate that doesn't match the RBIM, and an expired ID. The birthdate is skipped when the ID or the RBIM has none, and an ID without an expiry date passes.

- A rejection returns `id_rejected` with a message for the resident. Nothing is saved, and the browser deletes the rejected photos.
- If the call fails, the resident isn't verified and sees an error asking them to try again.
- Names match on whole words, ignoring accents and punctuation, with "De La" read as "Dela" and "Ma." as "Maria".
- Printed and digital IDs are accepted, since the printed ePhilID, the digital National ID and the Digital TIN ID are valid.
- The check can't prove an ID is genuine. Only the agency that issued it can confirm that.
- `store: false` keeps the photo out of OpenAI's stored responses, but its abuse monitoring logs can still hold it for up to 30 days. Only the front photo is sent.
- `forceReasoning` is set because the installed `@ai-sdk/openai` doesn't recognize `gpt-6-luna` as a reasoning model and would drop the effort setting.

## Receipt check

Document requests and court reservations paid through GCash come with a screenshot of the receipt. `readReceiptImage` reads its reference number, amount, the recipient's number and name, whether the payment was completed, and signs of editing. As with the valid ID check, the AI only reads and isn't told what to expect; code does the comparing. It runs twice:

1. **On the form.** `useReceiptReading` shrinks the image, since a server action accepts up to 1 MB, and sends it to `readReceipt` (`src/actions/receipts.ts`). The form shows the amount and reference number it read, or why the resident has to upload another receipt, and doesn't submit until that's fixed.
2. **On submit.** `checkReceipt` reads the uploaded file again, since anything sent by the browser could be changed, and applies the same rules. The reference number it reads is the one saved.

- `getReceiptError` (`src/lib/payment-receipt.ts`) refuses an image that isn't a receipt, a receipt whose amount or reference number can't be read, an amount lower than what's due, and a receipt where neither the recipient's number nor name fits the barangay's GCash, including one that shows neither. It also refuses a receipt that was already used, which `readReceipt` and `checkReceipt` look up with `findPaymentReferenceUse`.
- `findReceiptIssues` saves what the AI is less sure of in `receiptIssues` for admins to judge: an overpayment, which the resident couldn't fix with another screenshot, a recipient that only partly matches, a payment that isn't completed, and signs of editing.
- GCash and banks hide part of the recipient's number and name, and not always the same part. The AI copies both as printed, with `*` for each hidden character, and `fitsGcashNumber` and `fitsGcashAccountName` check that the visible digits and letters fit the number and account name in Barangay Settings, wherever the hidden parts are. How many characters are hidden is ignored, because the AI counts them differently each time. Fewer than 4 visible digits after the 0 or +63 is too little to call a match, since the first 3 are only the network's.

  | Number | Name | Result |
  |---|---|---|
  | Fits | Fits or isn't shown | Accepted |
  | Fits | Doesn't fit | Flagged for admins |
  | Doesn't fit | Fits | Flagged, since the number may only be misread |
  | Isn't shown | Fits | Accepted |
  | Doesn't fit or isn't shown | Doesn't fit or isn't shown | Refused, or cropping out the recipient would get around the check |

- An edit that keeps the receipt and the amount due isn't checked again, so a changed fee or a misread can't block an unrelated edit.
- Only admins see `receiptIssues`, in the Submission Info. The server blanks it for residents, so it doesn't teach anyone how to pass the check.
- If the call fails or takes over 20 seconds, the resident is asked to try again. Saving it unchecked would let an image the AI can't open skip the check. `receiptIssues` is null only for receipts from before this check.
- O and 0, and I, L and 1, count as the same when looking for a used reference number, since the AI can mix them up. In testing it also dropped a digit from a long bank reference now and then, which would let that receipt be used twice. GCash's 13 digits were always read right.
- The check can't prove a payment was made. Only GCash's transaction history shows that.
- `store: false` applies here too.

## Voice input

The chat input's microphone (`VoiceInputButton`) records with `MediaRecorder` at a low bitrate and stops at 60 seconds, which keeps a recording around 240 KB, under the 1 MB server action body limit. `transcribeVoiceInput` checks the user is signed in and the audio is non-empty and under 1 MB, then transcribes it with `gpt-4o-mini-transcribe`. No language is set, so Filipino, English and Taglish are detected automatically, and a short prompt names the barangay to help with local names. The text goes into the input box for the user to review before sending.

## Cost and limits

- Each chat message makes four OpenAI calls (screening, query rewrite, query embedding, reply) plus one per tool step. The embedding is skipped when there's nothing to search for, and a rejected message has no reply call.
- `/api/chat` and the portal layout both set `maxDuration = 60` seconds.
- There's no rate limiting in the app. Set a usage limit on the OpenAI project.
- `gpt-4.1-mini` was tried for the chat in November 2026 and did no better at about 2.7 times the price.

## Files

| File | What it does |
|---|---|
| `src/app/api/chat/route.ts` | The chat endpoint |
| `src/features/assistant/` | Assistant server flow, prompts, model settings, context retrieval, tools, chat UI and voice action |
| `src/actions/knowledge-base.ts` | Upload, list and delete knowledge base documents |
| `src/actions/complaints.ts` | `analyzeComplaint`, `generateComplaintInsight` |
| `src/lib/valid-id-check.ts` | `checkValidIdPhoto` and its rules |
| `src/lib/receipt-check.ts`, `src/actions/receipts.ts` | `readReceiptImage`, `checkReceipt` and its rules, `readReceipt` |
| `src/features/assistant/actions/voice-transcription.ts` | `transcribeVoiceInput` |
| `src/features/assistant/portal-actions/`, `src/features/assistant/actions/portal-actions.ts` | What the assistant can do for the user once they confirm it |
| `src/schemas/complaint-schema.ts` | The two complaint AI output schemas |
| `src/features/assistant/ui/`, `src/components/ai-elements/` | The chat UI |
| `src/components/barangay-settings/knowledge-base-manager.tsx` | The knowledge base card |
