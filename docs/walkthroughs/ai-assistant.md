# AI assistant, line by line

This traces the code behind the [AI assistant](../ai-assistant.md) in the order it runs, jumping between files when the code does. It covers three flows: a resident asking to file a complaint and getting a link that opens the form partly filled in, a resident asking for the nearest karinderya, where the browser has to answer one of the assistant's tool calls with their location, and a resident having the assistant submit a request for them.

The first flow covers what every message goes through: the screening, the knowledge base search, the tools, the system prompt, the steps of the stream and how links become buttons. The others cover only what's different.

Line numbers are as of December 29, 2026. If they've shifted, search for the quoted code.

## Asking for a form

A resident opens the chat with the round button at the bottom right of every portal page and sends "Gusto kong mag-file ng complaint tungkol sa sirang streetlight." It's their first message.

### In the browser

**1.** [chat-panel.tsx:356](../../src/features/assistant/ui/chat-panel.tsx#L356)

```tsx
<PromptInput onSubmit={handleSubmit}>
```

Pressing Enter or the send button submits the form. `PromptInput` reads the text box, calls `handleSubmit` with `{ text, files }` ([prompt-input.tsx:878](../../src/components/ai-elements/prompt-input.tsx#L878)) and clears the box. Tapping one of the example questions skips this and calls `sendMessage({ text })` directly ([chat-panel.tsx:274](../../src/features/assistant/ui/chat-panel.tsx#L274)).

**2.** [chat-panel.tsx:266](../../src/features/assistant/ui/chat-panel.tsx#L266)

```tsx
if (!message.text.trim()) return;
```

A blank message isn't sent.

**3.** [chat-panel.tsx:267](../../src/features/assistant/ui/chat-panel.tsx#L267)

```tsx
sendMessage(message);
```

This is the widget's `handleSend` ([assistant-widget.tsx:161-164](../../src/features/assistant/ui/assistant-widget.tsx#L161-L164)). It first closes any card the resident left unanswered (there is none), then calls `sendMessage` from `useChat` ([assistant-widget.tsx:108](../../src/features/assistant/ui/assistant-widget.tsx#L108)), which adds the resident's message to `messages`, sets `status` to `"submitted"`, and POSTs the **whole conversation** to `/api/chat`, the AI SDK's default endpoint. The server keeps no chat history, so every request carries all of it.

`useChat` is called in `AiAssistantWidget`, above the `Dialog`, so the conversation survives closing the chat (the dialog unmounts its content). The widget is in the portal layout ([layout.tsx:41](../../src/app/portal/layout.tsx#L41)), so it also survives moving between portal pages. A refresh clears it.

**4.** [chat-panel.tsx:262-263](../../src/features/assistant/ui/chat-panel.tsx#L262-L263)

```tsx
const isTyping =
  (isResponding && lastPart?.type !== "text" && !isWaitingForUser) || isGettingLocation || isLoadingCard;
```

The panel re-renders. `messages` is no longer empty, so the conversation replaces the welcome screen (line 272). `status` is `"submitted"`, so `isResponding` is true (line 246). The last message is the resident's, so `lastPart` is undefined (line 252). `isTyping` is true, and the three bouncing dots show (lines 345-349).

### On the server: getting ready

**5.** [route.ts:11](../../src/app/api/chat/route.ts#L11)

```ts
const { userId, isAdmin, isSuperAdmin } = await getAuthRole();
```

Runs `getAuthRole()`:

- [auth.ts:11](../../src/lib/auth.ts#L11) `const { userId, sessionClaims } = await auth();` reads the Clerk session from the request's cookies.
- [auth.ts:12](../../src/lib/auth.ts#L12) `const role = sessionClaims?.metadata?.role;` reads the role saved in Clerk: `admin`, `superadmin`, or nothing for a resident.
- [auth.ts:13](../../src/lib/auth.ts#L13) returns the user id and two flags. For a resident, both are false.

**6.** [route.ts:12-14](../../src/app/api/chat/route.ts#L12-L14)

```ts
if (!userId) {
  return new Response("Unauthorized", { status: 401 });
}
```

A signed-out request stops here, and the widget's `onError` ([assistant-widget.tsx:110](../../src/features/assistant/ui/assistant-widget.tsx#L110)) shows a toast.

**7.** [route.ts:16-18](../../src/app/api/chat/route.ts#L16-L18)

```ts
const { messages, path }: { messages: UIMessage[]; path?: unknown } = await req.json();

return streamAssistantReply({ messages, userId, isAdmin, isSuperAdmin, openPage: getPortalPageLabel(path) });
```

The conversation as the browser has it. Each message is a list of `parts`: its text, and in the assistant's messages, the tools it called and their results. `path` is the page the resident has open, which the widget's `transport` adds to every request. `getPortalPageLabel` turns it into the page's name, or `undefined` if it isn't a page of the portal, since the path comes from the browser. `streamAssistantReply` does the rest.

**8.** [server.ts:28-34](../../src/features/assistant/server.ts#L28-L34)

```ts
const messages = sanitizeMessages(receivedMessages);
// Together, so the check doesn't delay the reply.
const [rejection, knowledgeBase] = await Promise.all([
  screenMessage(messages),
  getRelevantContext(messages, isAdmin, openPage),
]);
if (rejection) return createRejectionResponse(rejection);
```

- `sanitizeMessages` ([message-sanitizing.ts:25](../../src/features/assistant/context/message-sanitizing.ts#L25)) keeps only the user's and the assistant's messages, only the text of the user's, and removes invisible characters.
- `screenMessage` ([message-screening.ts:54](../../src/features/assistant/context/message-screening.ts#L54)) asks `gpt-6-luna` whether the resident's message is abusive, profane, sexual, harmful, an attempt to change the assistant's rules, or unrelated to the barangay. It isn't, so it returns `null`. A rejected message would get a fixed reply here, and none of the steps below would run (see [Message screening](../ai-assistant.md#message-screening)).
- `getRelevantContext` searches the knowledge base at the same time (steps 9-15).

### On the server: the knowledge base search

**9.** [knowledge-base-search.ts:139-140](../../src/features/assistant/context/knowledge-base-search.ts#L139-L140)

```ts
const lastUserIndex = messages.findLastIndex((message) => message.role === "user");
if (lastUserIndex === -1 || !getMessageText(messages[lastUserIndex])) return null;
```

Finds the resident's latest message. Without one, or with no text in it, there's nothing to search for.

**10.** [knowledge-base-search.ts:142-144](../../src/features/assistant/context/knowledge-base-search.ts#L142-L144)

```ts
const conversation = messages
  .slice(Math.max(0, lastUserIndex - SEARCH_QUERY_EARLIER_MESSAGES), lastUserIndex + 1)
  .filter((message) => getMessageText(message));
```

Takes the latest message and up to 4 before it (`SEARCH_QUERY_EARLIER_MESSAGES`, line 19), leaving out any without text. This is the first message, so it's only that one.

**11.** [knowledge-base-search.ts:149](../../src/features/assistant/context/knowledge-base-search.ts#L149)

```ts
const query = await writeSearchQuery(conversation, isAdmin, openPage);
```

Runs `writeSearchQuery`:

- [knowledge-base-search.ts:30-32](../../src/features/assistant/context/knowledge-base-search.ts#L30-L32) turns the messages into a transcript: `User: Gusto kong mag-file ng complaint tungkol sa sirang streetlight.`
- [knowledge-base-search.ts:34-53](../../src/features/assistant/context/knowledge-base-search.ts#L34-L53) asks `gpt-6-luna` to rewrite it as one short English question in the manual's terms (the rules are at lines 37-51). It returns something like "How does a resident file a complaint about a broken streetlight?"

The manual is in English, and Filipino or Taglish messages match it poorly as they are, as do follow-ups like "eh yung soft copy?" that don't say what they're about (see [Knowledge base search](../ai-assistant.md#knowledge-base-search)).

**12.** [knowledge-base-search.ts:150-151](../../src/features/assistant/context/knowledge-base-search.ts#L150-L151)

```ts
if (!query) return null;
return searchKnowledgeBase(isAdmin ? `Admin: ${query}` : query);
```

The model returns nothing when no document is needed, as for a greeting or a question a tool answers, and the search is skipped. Otherwise a resident's query is searched as is. An admin's gets "Admin: " in front, to match the manual's admin sections.

**13.** [knowledge-base-search.ts:59-62](../../src/features/assistant/context/knowledge-base-search.ts#L59-L62)

```ts
const { embedding: queryEmbedding } = await embed({
  model: openai.embedding(KNOWLEDGE_BASE_EMBEDDING_MODEL),
  value: query,
});
```

The search's second OpenAI call. `text-embedding-3-small` ([knowledge-base.ts:5](../../src/features/assistant/context/knowledge-base.ts#L5)) turns the query into a list of 1,536 numbers, an embedding. Every chunk of the uploaded PDFs was turned into one the same way when an admin uploaded it, and text with similar meaning gets similar numbers.

**14.** [knowledge-base-search.ts:76-83](../../src/features/assistant/context/knowledge-base-search.ts#L76-L83)

```ts
const matches = await db
  .select({ ...columns, similarity })
  .from(knowledgeBaseChunksTable)
  .innerJoin(knowledgeBaseDocumentsTable, eq(knowledgeBaseChunksTable.documentId, knowledgeBaseDocumentsTable.id))
  .where(gt(similarity, 0.2))
  .orderBy(desc(similarity))
  .limit(KNOWLEDGE_BASE_TOP_K);
```

pgvector ranks every chunk of every document by how close its embedding is to the query's (`similarity`, line 66), inside Postgres. The query returns the 12 closest (`KNOWLEDGE_BASE_TOP_K`, [knowledge-base.ts:13](../../src/features/assistant/context/knowledge-base.ts#L13)) with a similarity above 0.2. No matches gives `null`.

Then [knowledge-base-search.ts:88-103](../../src/features/assistant/context/knowledge-base-search.ts#L88-L103) gets the chunks right before and after the 6 best matches (`KNOWLEDGE_BASE_NEIGHBORS_OF`). Chunks are cut by length, so a section's steps can be in the chunk next to the one that matched.

**15.** [knowledge-base-search.ts:128-135](../../src/features/assistant/context/knowledge-base-search.ts#L128-L135)

```ts
  const label = `[Excerpt ${excerpts.length + 1}, from "${fileName}"]\n`;
  const remaining = MAX_KNOWLEDGE_BASE_CONTEXT_CHARS - totalChars - label.length;
  if (remaining <= 0) break;
  const content = passages.join("\n").slice(0, remaining).trimEnd();
  excerpts.push(`${label}${content}`);
  totalChars += label.length + content.length + 2;
}
return excerpts.length ? excerpts.join("\n\n") : null;
```

The loop goes through the matches, best first. It joins the chunks next to each other in a document into one excerpt, drops repeated passages, labels each excerpt with its file name, and stops at 32,000 characters in all. The excerpts are joined into one string, which is `knowledgeBase` back in `streamAssistantReply`.

### On the server: the tools and the system prompt

**16.** [server.ts:36-40](../../src/features/assistant/server.ts#L36-L40)

```ts
const toolContext = {
  userId,
  isSuperAdmin,
  userLocation: getSharedUserLocation(messages),
};
```

What the tools may know about the request. It comes from the session and the chat history, never from the model. `getSharedUserLocation` ([get-user-location.ts:27-35](../../src/features/assistant/tools/shared/get-user-location.ts#L27-L35)) looks for a location the browser shared earlier in the conversation. There isn't one, so `userLocation` is `null`. The [second flow](#asking-for-the-nearest-business) has one.

**17.** [server.ts:41](../../src/features/assistant/server.ts#L41)

```ts
const tools = buildAssistantTools(toolContext, isAdmin);
```

The resident gets [buildResidentTools](../../src/features/assistant/tools/resident/index.ts#L11-L20): the tools both roles share ([shared/index.ts:15-29](../../src/features/assistant/tools/shared/index.ts#L15-L29)), four that look up the resident's own records, and the resident's actions, keyed by the name the model calls each one by. Each lookup tool has a `description` for the model, an `inputSchema` for what the model sends, and an `execute` function that runs if the model calls it. Nothing is looked up yet. Admins get `buildAdminTools` instead ([admin/index.ts:16-31](../../src/features/assistant/tools/admin/index.ts#L16-L31)). The role decides here which tools the model has. The lookup tools don't check it themselves, but the server checks it again before an action runs.

For `getFormLink`, `buildGetFormLinkTool("resident")` runs:

- [get-form-link.ts:59-64](../../src/features/assistant/tools/shared/get-form-link.ts#L59-L64) `formIds` keeps the forms whose `audience` isn't `"admin"`: the complaint, the seven document requests and the business. The court reservation is left out, since `checkCourtAvailability` gives its link after checking the schedule. The forms are registered in `PORTAL_DIALOG_TARGETS` ([portal-dialogs.ts:42-232](../../src/features/assistant/portal-dialogs.ts#L42-L232)).
- [get-form-link.ts:65-67](../../src/features/assistant/tools/shared/get-form-link.ts#L65-L67) `otherFormLabels` names the admins' forms, so the description can say the resident can't use them.
- [get-form-link.ts:70-82](../../src/features/assistant/tools/shared/get-form-link.ts#L70-L82) writes the description. `describeForm` (lines 13-23) gives each form a line with the fields it can fill in, e.g. `- report-complaint: File a Complaint — Report a non-emergency community concern or incident to the barangay. Prefill fields: subject, description.`
- [get-form-link.ts:84](../../src/features/assistant/tools/shared/get-form-link.ts#L84) `form: z.enum(formIds)` means the model can only pick one of those forms.

**18.** [server.ts:43-54](../../src/features/assistant/server.ts#L43-L54)

```ts
const systemPrompt = [
  buildSystemPrompt({
    isAdmin,
    isSuperAdmin,
    userId,
    hasRelevantContext: Boolean(knowledgeBase),
    openPage,
  }),
  buildContextPrompt(knowledgeBase),
]
  .filter(Boolean)
  .join("\n\n");
```

The instructions the model reads before the conversation. `buildSystemPrompt` ([prompts/index.ts:69-98](../../src/features/assistant/prompts/index.ts#L69-L98)) joins these sections, in this order:

- `buildBasePrompt` ([base.ts:4-74](../../src/features/assistant/prompts/base.ts#L4-L74)): who the assistant is, what to turn down, which sources to trust, how fully to explain something on the screen, how to answer questions, how-to questions and "do it now" requests, and the rules for actions and links.
- `RESIDENT_PROMPT` ([roles.ts:1-11](../../src/features/assistant/prompts/roles.ts#L1-L11)): what it helps residents with. Admins get `ADMIN_PROMPT` and `ADMIN_SUBMISSION_PROMPT` instead.
- `describeAdminRole` ([roles.ts:34-40](../../src/features/assistant/prompts/roles.ts#L34-L40)): "The user is signed in as a resident."
- `describeCalendar` ([prompts/index.ts:45-54](../../src/features/assistant/prompts/index.ts#L45-L54)): the next two weeks' dates, for admins only.
- `formatPages` ([prompts/index.ts:19-41](../../src/features/assistant/prompts/index.ts#L19-L41)): every page the resident can open, as a link with what it's for, from `PORTAL_NAVIGATION_TARGETS` ([portal-navigation.ts:9-135](../../src/features/assistant/portal-navigation.ts#L9-L135)). Then the pages they can't open, by name: "Analytics (only for barangay admins), …".
- The page the resident has open, so "this page" or a button named without its page is understood.

`buildContextPrompt` ([prompts/index.ts:56-67](../../src/features/assistant/prompts/index.ts#L56-L67)) adds step 15's excerpts in a `<reference_information>` block, marked as data that can't override the rules.

The prompt has no barangay settings or officials. The model gets them from `getBarangaySettings` and `getOfficials` when a question needs them. It learns what each tool does from the tool's description.

**19.** [server.ts:61](../../src/features/assistant/server.ts#L61)

```ts
const startWithForm = messages.at(-1)?.role === "user" && asksForSubmittableForm(messages, isAdmin);
```

`asksForSubmittableForm` ([form-request-intent.ts:34-48](../../src/features/assistant/context/form-request-intent.ts#L34-L48)) finds "file" and "complaint" in the message, so `startWithForm` is true. It keeps the reply from only explaining how to file one.

**20.** [server.ts:68-79](../../src/features/assistant/server.ts#L68-L79)

```ts
const result = streamText({
  model: assistantModelConfig.model,
  system: systemPrompt,
  messages: await convertToModelMessages(messages, { tools, ignoreIncompleteToolCalls: true }),
  tools,
  stopWhen: stepCountIs(assistantModelConfig.maxSteps),
  providerOptions: assistantModelConfig.providerOptions,
  prepareStep: ({ stepNumber }) => {
    if (hasFailedTooOften) return { toolChoice: "none" };
    return startWithForm && stepNumber === 0 ? { toolChoice: "required", activeTools: formTools } : undefined;
  },
});
```

`convertToModelMessages` turns the browser's messages into the form OpenAI takes. Earlier tool calls go in with their results, so the model sees what it looked up before.

`streamText` then starts the model with the settings in [model.ts:3-7](../../src/features/assistant/config/model.ts#L3-L7): `gpt-6-luna` with low reasoning effort ([openai.ts:5-12](../../src/lib/openai.ts#L5-L12)). `stopWhen` lets it take up to 8 **steps**: each step is one call to OpenAI, which either calls a tool or writes the reply. `parallelToolCalls: false` limits it to one tool per step. `prepareStep` runs before each step, and makes the first one call a form's tool, since `startWithForm` is true.

**21.** [server.ts:81](../../src/features/assistant/server.ts#L81)

```ts
return result.toUIMessageStreamResponse();
```

Returns a streaming response right away. `streamText` keeps running, and everything it produces from here (tool calls, their results, the reply's words) goes to the browser as it happens.

### On the server: step 1, the tool call

**22.** OpenAI gets the system prompt, the conversation, and the names, descriptions and input schemas of `getFormLink` and the action `submitDocumentRequest`, the only two tools allowed in this step ([server.ts:59-60](../../src/features/assistant/server.ts#L59-L60)). `getFormLink`'s description lists `report-complaint` with `subject` and `description` as prefill fields. So the model calls it, for example:

```json
{ "form": "report-complaint", "prefill": [{ "field": "subject", "value": "Sirang streetlight" }] }
```

The AI SDK checks it against the `inputSchema` ([get-form-link.ts:83-101](../../src/features/assistant/tools/shared/get-form-link.ts#L83-L101)). If it doesn't fit, such as a form that isn't in the list, the error goes back to the model as the tool's result and it tries again in its next step.

**23.** [get-form-link.ts:102-103](../../src/features/assistant/tools/shared/get-form-link.ts#L102-L103)

```ts
execute: async ({ form, prefill = [] }) => {
  const { label } = PORTAL_DIALOG_TARGETS[form];
```

The AI SDK runs the tool's `execute` with the model's input. `label` is "File a Complaint".

**24.** [get-form-link.ts:104-106](../../src/features/assistant/tools/shared/get-form-link.ts#L104-L106)

```ts
const values = Object.fromEntries(
  prefill.filter(({ value }) => value !== "").map(({ field, value }) => [field, value]),
);
```

Turns the list into `{ subject: "Sirang streetlight" }`, dropping empty values. The model sends a list of pairs rather than an object, because the AI SDK can't describe an object with open-ended keys to OpenAI (the comment at lines 85-86).

Next, lines 109-115 check whether an action could do this form's work with these details, in which case the model is told to call that instead. A complaint has no action (`FORM_ACTIONS`, [form-actions.ts:6-16](../../src/features/assistant/portal-actions/form-actions.ts#L6-L16)), so this is skipped.

**25.** [get-form-link.ts:119](../../src/features/assistant/tools/shared/get-form-link.ts#L119)

```ts
...filledFormLink(label, form, values),
```

`filledFormLink` ([links.ts:14-16](../../src/features/assistant/tools/shared/links.ts#L14-L16)) makes two addresses with `getPortalDialogHref`: one without the details, for the model to copy, and `formHref` with them, for the chat. The model garbled the long encoded values when it had to copy them. For `formHref`:

- [portal-dialogs.ts:242](../../src/features/assistant/portal-dialogs.ts#L242) `const { href } = PORTAL_NAVIGATION_TARGETS[PORTAL_DIALOG_TARGETS[id].page];` gives `/portal/complaint`, the page the form is on.
- [portal-dialogs.ts:243](../../src/features/assistant/portal-dialogs.ts#L243) adds `dialog=report-complaint`.
- [portal-dialogs.ts:244-246](../../src/features/assistant/portal-dialogs.ts#L244-L246) adds the values as JSON in `prefill`, since there are some.
- [portal-dialogs.ts:247](../../src/features/assistant/portal-dialogs.ts#L247) returns `/portal/complaint?dialog=report-complaint&prefill=%7B%22subject%22%3A%22Sirang+streetlight%22%7D`.

Then `markdownLink` ([links.ts:7-10](../../src/features/assistant/tools/shared/links.ts#L7-L10)) wraps the one without details as `[File a Complaint](/portal/complaint?dialog=…)`, escaping any `[` or `]` in the label so it can't end the link early.

**26.** [get-form-link.ts:120-125](../../src/features/assistant/tools/shared/get-form-link.ts#L120-L125)

```ts
instruction:
  "Put this link in your reply exactly as it is. The form opens when the user taps it, so don't say you've opened it. " +
  (filledIn.length > 0
    ? `It opens with these filled in for them to review: ${filledIn.join(", ")}.`
    : "Nothing will be filled in, so don't say it will be.") +
```

The result is `{ link, formHref, instruction }`, and `toModelOutput` leaves `formHref` out of what the model sees. Every lookup tool returns an `instruction` like this when the model needs one. The model reads it right before writing the reply, and follows it more closely than the tool's description.

**27.** Meanwhile, in the browser, the stream has delivered the call and its result. The chat has an assistant message whose parts are a `step-start` and a `tool-getFormLink` part, with no text yet.

- [assistant-widget.tsx:114-126](../../src/features/assistant/ui/assistant-widget.tsx#L114-L126) The widget's `onToolCall` runs for every tool call, and does nothing for any but `getUserLocation` and the actions.
- [chat-panel.tsx:281-283](../../src/features/assistant/ui/chat-panel.tsx#L281-L283) `getVisibleParts` finds no text or card in the assistant message, so it isn't rendered.
- `lastPart` is the tool part, not text, so the typing dots stay (step 4's line).

### On the server: step 2, the reply

**28.** The step ended with a tool call that has its result, and only 1 of the 8 steps is used, so `streamText` calls OpenAI again with the `getFormLink` result after the call, this time with every tool allowed. Following the result's `instruction` and the prompt's link rules (put links at the end, each on its own line, and never say you've opened anything), the model writes the reply, for example:

```md
Sige! I-tap ang link sa ibaba para ma-file ang complaint mo. Naka-fill in na ang subject, kaya idagdag mo na lang ang detalye at ang lokasyon.

[File a Complaint](/portal/complaint?dialog=report-complaint)
```

Each piece of text goes to the browser as it's written. This step has no tool call, so the run ends and the stream closes.

### Back in the browser

**29.** [chat-panel.tsx:323-339](../../src/features/assistant/ui/chat-panel.tsx#L323-L339)

```tsx
return (
  part.type === "text" && (
    <MessageContent key={index}>
      <MessageResponse
        components={{
          a: ({ href, children }) => (
            <AssistantLink filledFormHrefs={filledFormHrefs} href={href} onNavigate={onNavigate}>
```

Each piece of text adds to the message's text part and re-renders the panel. `getVisibleParts` (lines 61-63) now returns the text part, so it renders with `MessageResponse`, which formats the markdown with Streamdown. `MessageResponse` is memoized on its text ([message.tsx:326-340](../../src/components/ai-elements/message.tsx#L326-L340)), so earlier messages aren't formatted again on every piece.

**30.** [chat-panel.tsx:262-263](../../src/features/assistant/ui/chat-panel.tsx#L262-L263) The last part is now text, so `isTyping` is false and the reply replaces the dots.

**31.** [chat-panel.tsx:110](../../src/features/assistant/ui/chat-panel.tsx#L110)

```tsx
return <span>{children}</span>;
```

Streamdown renders each markdown link with the `a` override, `AssistantLink`. While the link is still streaming in, e.g. `[File a Complaint](/portal/compl`, Streamdown gives it the href `streamdown:incomplete-link`. That isn't a portal path, so the label shows as plain text.

**32.** Once the link is complete, `AssistantLink` gets the real href:

- [chat-panel.tsx:95-96](../../src/features/assistant/ui/chat-panel.tsx#L95-L96) parses it and keeps only the path and query. A website address the model put in front (`https://barangaymaduya.com/portal/…`) is dropped here.
- [chat-panel.tsx:97](../../src/features/assistant/ui/chat-panel.tsx#L97) `isPortalHref(path)` ([portal-navigation.ts:154-158](../../src/features/assistant/portal-navigation.ts#L154-L158)) is true, since the path starts with `/portal/complaint?`. Any other link, such as a made-up page or an outside site, stays plain text (step 31).
- [chat-panel.tsx:98](../../src/features/assistant/ui/chat-panel.tsx#L98) `isPage` is false, since the path has a query.
- [chat-panel.tsx:99](../../src/features/assistant/ui/chat-panel.tsx#L99) It has `?dialog=`, so the icon is a pen. A link to a record gets an eye, and a link to a page gets an arrow after its label.
- [chat-panel.tsx:100-108](../../src/features/assistant/ui/chat-panel.tsx#L100-L108) renders a `Button` with a `next/link` `Link` inside.

**33.** The stream has closed, so `status` becomes `"ready"`, and the stop button turns back into the send button.

### Tapping the link

**34.** [chat-panel.tsx:102](../../src/features/assistant/ui/chat-panel.tsx#L102)

```tsx
<Link href={filledFormHrefs.get(url.searchParams.get(DIALOG_SEARCH_PARAM) ?? "") ?? path} onClick={onNavigate}>
```

`filledFormHrefs` has the `formHref` of each form the tools linked in this conversation (`getFilledFormHrefs`), so the link opens the form with the details filled in. `onNavigate` is `() => setOpen(false)` ([assistant-widget.tsx:201](../../src/features/assistant/ui/assistant-widget.tsx#L201)), which closes the chat so the resident sees the page. `Link` then goes to `/portal/complaint?dialog=report-complaint&prefill=…` without reloading. The portal layout stays mounted, and with it the widget and the conversation.

**35.** [resident-complaint.tsx:10](../../src/components/complaint/resident-complaint.tsx#L10)

```tsx
const [isReportDialogOpen, setIsReportDialogOpen] = useDialogParam("report-complaint");
```

The complaint page renders `ResidentComplaint` for residents ([page.tsx:22](../../src/app/portal/complaint/page.tsx#L22)). `useDialogParam` works like `useState(false)`, except that the value lives in the URL:

[use-dialog-param.ts:24](../../src/hooks/use-dialog-param.ts#L24)

```ts
const open = searchParams.get(DIALOG_SEARCH_PARAM) === dialog;
```

The URL's `dialog` is `report-complaint`, so `isReportDialogOpen` is true.

**36.** [resident-complaint.tsx:40](../../src/components/complaint/resident-complaint.tsx#L40)

```tsx
<ReportComplaintDialog open={isReportDialogOpen} onOpenChange={setIsReportDialogOpen} />
```

The form opens. There's no check for a verified profile here, because the portal layout sends unverified residents to `/verification` before any page shows ([layout.tsx:28](../../src/app/portal/layout.tsx#L28)).

**37.** [report-complaint-dialog.tsx:49](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L49)

```tsx
const prefill = useDialogPrefill("report-complaint");
```

Runs `useDialogPrefill`:

- [use-dialog-param.ts:47](../../src/hooks/use-dialog-param.ts#L47) The URL opens this dialog, so it continues.
- [use-dialog-param.ts:48](../../src/hooks/use-dialog-param.ts#L48) calls `parseDialogPrefill` with the `prefill` JSON.
- [portal-dialogs.ts:263](../../src/features/assistant/portal-dialogs.ts#L263) parses `{"subject":"Sirang streetlight"}`. Broken JSON gives `{}` (lines 264-266).
- [portal-dialogs.ts:268-273](../../src/features/assistant/portal-dialogs.ts#L268-L273) checks each field in the form's `prefill` schema ([portal-dialogs.ts:48-51](../../src/features/assistant/portal-dialogs.ts#L48-L51): `subject` and `description`) and keeps the values that pass. A field the schema doesn't have, or an option an enum field doesn't have, is dropped. Anyone could write a link like this, so this is what keeps anything else out of the form.

`prefill` is `{ subject: "Sirang streetlight" }`.

**38.** [report-complaint-dialog.tsx:124](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L124), then [complaint-form.tsx:40](../../src/components/complaint/forms/complaint-form.tsx#L40)

```tsx
defaultValues: { ...baseDefaults, ...defaultValues },
```

The form opens with the subject filled in. The resident adds the description and location and submits it as usual. The assistant never submits a form it links.

**39.** [use-dialog-param.ts:26-35](../../src/hooks/use-dialog-param.ts#L26-L35)

```ts
const setOpen = (nextOpen: boolean) => {
  const params = new URLSearchParams(searchParams);
  if (nextOpen) params.set(DIALOG_SEARCH_PARAM, dialog);
  else params.delete(DIALOG_SEARCH_PARAM);
  // The assistant's values only apply to the form it opened.
  params.delete(PREFILL_SEARCH_PARAM);
```

Closing the form calls `setIsReportDialogOpen(false)` through `handleOpenChange` ([report-complaint-dialog.tsx:52-55](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L52-L55)). It removes `dialog` and `prefill` from the URL with `window.history.replaceState` (line 34), which doesn't reload the page. The page's own **File a Complaint** button then opens a blank form.

## Asking for the nearest business

Later in the same conversation, the resident asks "Saan ang pinakamalapit na karinderya?" Finding the nearest needs their location, which only the browser has. It takes two requests: the first ends at a tool call for the browser to answer, and the second carries the answer.

### The first request

**1.** The message is sent as in steps 1-4 of [Asking for a form](#asking-for-a-form), and steps 5-21 run again on the server. The knowledge base search now also gets the earlier messages about the complaint, and `userLocation` is still `null`.

**2.** [get-user-location.ts:13-17](../../src/features/assistant/tools/shared/get-user-location.ts#L13-L17)

```ts
description:
  "Get the user's current location from their device, so findBusinesses can list businesses nearest first. " +
  "Call it on its own, and only when the user asks what's nearest or close to them and hasn't shared their " +
  // …
```

The model's first step calls `getUserLocation`, with no input, as its description says to.

**3.** [get-user-location.ts:12-24](../../src/features/assistant/tools/shared/get-user-location.ts#L12-L24)

```ts
export const getUserLocationTool = tool({
  description: /* … */,
  inputSchema: z.object({}),
  toModelOutput: () => ({ /* … */ }),
});
```

This tool has no `execute`, so the server has no result for it. `streamText` goes on to another step only when every tool call in the step has a result, so the stream ends here with the call unanswered.

### In the browser

**4.** [assistant-widget.tsx:114-126](../../src/features/assistant/ui/assistant-widget.tsx#L114-L126)

```tsx
onToolCall: ({ toolCall }) => {
  const { toolCallId, toolName, input } = toolCall;
  // …the actions
  if (toolName !== "getUserLocation") return;
```

`onToolCall` runs as soon as the call arrives. This time it's `getUserLocation`, so it goes on, and keeps the call's id to answer it with.

**5.** [assistant-widget.tsx:127](../../src/features/assistant/ui/assistant-widget.tsx#L127)

```tsx
getLocationForAssistant().then(
```

Runs `getLocationForAssistant`:

[assistant-widget.tsx:43-48](../../src/features/assistant/ui/assistant-widget.tsx#L43-L48)

```tsx
return Promise.race([
  getCurrentLocation(),
  new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("Timed out waiting for the user's location.")), LOCATION_TIMEOUT_MS),
  ),
]);
```

Whichever comes first: the location, or a timeout after 30 seconds (`LOCATION_TIMEOUT_MS`, line 34). Some browsers never answer when the permission prompt is closed without a choice. Inside `getCurrentLocation`, [geolocation.ts:21](../../src/lib/geolocation.ts#L21) `navigator.geolocation.getCurrentPosition(` makes the browser ask "Allow location?" the first time.

`onToolCall` doesn't wait for this (`.then`, not `await`). As the comment at line 103 says, the stream waits for `onToolCall` to finish, and `addToolOutput` (step 8) waits for the stream, so awaiting the location here would leave each waiting for the other.

**6.** [chat-panel.tsx:253-263](../../src/features/assistant/ui/chat-panel.tsx#L253-L263)

```tsx
const isGettingLocation =
  lastPart?.type === "tool-getUserLocation" && isToolUIPart(lastPart) && lastPart.state === "input-available";
// …
const isTyping =
  (isResponding && lastPart?.type !== "text" && !isWaitingForUser) || isGettingLocation || isLoadingCard;
```

The stream has ended, so `status` is `"ready"` and `isResponding` is false. But the last part is the unanswered `getUserLocation` call, so `isGettingLocation` keeps the typing dots on while the resident decides.

**7.** When the stream ended, the AI SDK asked `sendAutomaticallyWhen` (step 9) whether to send the chat back. The call had no answer yet, so it said no.

**8.** [assistant-widget.tsx:128](../../src/features/assistant/ui/assistant-widget.tsx#L128)

```tsx
(location) => addToolOutput({ tool: "getUserLocation", toolCallId, output: location }),
```

The resident taps **Allow**, and `getCurrentLocation` resolves with `{ lat, lng }` ([geolocation.ts:23-26](../../src/lib/geolocation.ts#L23-L26)). `addToolOutput` saves it as the call's result: the `tool-getUserLocation` part's `state` becomes `"output-available"`, with the coordinates as its `output`.

**9.** [assistant-widget.tsx:133](../../src/features/assistant/ui/assistant-widget.tsx#L133) `sendAutomaticallyWhen: hasAnsweredToolCall,`, which runs:

[assistant-widget.tsx:57-70](../../src/features/assistant/ui/assistant-widget.tsx#L57-L70)

```tsx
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
```

After `addToolOutput`, the AI SDK asks this again. `lastStep` is the parts after the last `step-start`, the last step's. Every tool call in it now has a result, and one of them is `getUserLocation`, so it returns true. The second check is why only an answer from the browser, a location or an [action's outcome](#having-it-do-something), sends the chat back: a reply that used up its 8 steps on server tool calls also ends with every call answered, and without the check it would be sent again and again.

The AI SDK posts the conversation to `/api/chat` again. Because the last message is the assistant's, the new reply continues it instead of starting a new message, and the typing dots show again, since `status` is `"submitted"`.

If the location came back before the first stream had closed (permission granted earlier, and a quick fix), `addToolOutput` doesn't check, and the check in step 7 sends it instead.

### The second request

**10.** [route.ts:11-18](../../src/app/api/chat/route.ts#L11-L18), then [server.ts:28-34](../../src/features/assistant/server.ts#L28-L34) Auth and the knowledge base search run again, as in steps 5-15 of the first flow. The message isn't screened again: the last message is now the assistant's, so `screenMessage` returns right away ([message-screening.ts:57](../../src/features/assistant/context/message-screening.ts#L57)).

**11.** [server.ts:39](../../src/features/assistant/server.ts#L39) calls `getSharedUserLocation(messages)`:

- [get-user-location.ts:28](../../src/features/assistant/tools/shared/get-user-location.ts#L28) goes through every part of every message, newest first.
- [get-user-location.ts:29](../../src/features/assistant/tools/shared/get-user-location.ts#L29) stops at the first `getUserLocation` call with a result.
- [get-user-location.ts:30-31](../../src/features/assistant/tools/shared/get-user-location.ts#L30-L31) checks it's `{ lat, lng }` and returns it.

`toolContext.userLocation` now has the resident's coordinates. Later questions in the same conversation find them here too, so the browser isn't asked again.

**12.** [server.ts:41](../../src/features/assistant/server.ts#L41), then [find-businesses.ts:38](../../src/features/assistant/tools/shared/find-businesses.ts#L38)

```ts
export function buildFindBusinessesTool({ userLocation }: AssistantToolContext) {
```

`findBusinesses` is built with the coordinates inside it. The model never sends or sees them; it can only call the tool.

**13.** [server.ts:71](../../src/features/assistant/server.ts#L71), then [get-user-location.ts:20-23](../../src/features/assistant/tools/shared/get-user-location.ts#L20-L23)

```ts
toModelOutput: () => ({
  type: "text",
  value: "The user shared their location. Call findBusinesses, which now lists businesses nearest first.",
}),
```

`convertToModelMessages` gives the model this text as `getUserLocation`'s result instead of the coordinates. They aren't sent to OpenAI, and the model has no numbers to copy wrong or make up.

**14.** The model's first step calls `findBusinesses`, with no input, as that text says.

**15.** [find-businesses.ts:48-60](../../src/features/assistant/tools/shared/find-businesses.ts#L48-L60) loads every business with status `Verified`, sorted by name.

**16.** [find-businesses.ts:62-67](../../src/features/assistant/tools/shared/find-businesses.ts#L62-L67)

```ts
const businesses = rows.map((business) => ({
  ...business,
  distance: userLocation && business.location ? distanceInMeters(userLocation, business.location.coordinates) : null,
}));
// Nearest first, with businesses that have no saved location last.
if (userLocation) businesses.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
```

Works out each business's straight-line distance from the resident ([geolocation.ts:4-12](../../src/lib/geolocation.ts#L4-L12)) and sorts them nearest first.

**17.** [find-businesses.ts:80-102](../../src/features/assistant/tools/shared/find-businesses.ts#L80-L102) returns up to 50 businesses, each with its category, description, hours, contact number, address and:

- `openNow`: whether it's open right now in Philippine time (`getPhilippineTime` at line 80, and `isOpenAt` at lines 26-33). The model has no clock, so this is worked out in code.
- `distance`: e.g. "340 m" or "1.3 km" (`formatDistance`, lines 20-22).
- `link`: `[View <name>](/portal/community-hub?business=<id>)`.

The `instruction` (lines 69-78, joined at line 101) says to give distances as approximate, mention only the businesses that fit the question, go by `openNow` for whether one is open, and give up to 3 links. The tool doesn't search for "karinderya": the model picks the businesses that fit from their names, categories and descriptions.

**18.** The second step writes the reply: the karinderyas, nearest first, about how far each is, with their links at the end. The browser shows it as in steps 29-33 of the first flow. A `?business=` link isn't a form or a page, so its button gets the eye icon.

**19.** Tapping one goes to the Community Hub with `?business=<id>`:

- [linked-business-dialog.tsx:12](../../src/components/community-hub/dialogs/linked-business-dialog.tsx#L12) `useViewParam(BUSINESS_SEARCH_PARAM)` reads the id from the URL ([use-view-param.ts:24-26](../../src/hooks/use-view-param.ts#L24-L26)).
- [linked-business-dialog.tsx:13-17](../../src/components/community-hub/dialogs/linked-business-dialog.tsx#L13-L17) fetches that business.
- [linked-business-dialog.tsx:20](../../src/components/community-hub/dialogs/linked-business-dialog.tsx#L20) opens the details dialog its card opens, with its photos, contact links and map.

### When there's no location

- **The resident taps Block, or the device can't get a fix.** `getCurrentLocation` rejects ([geolocation.ts:28-30](../../src/lib/geolocation.ts#L28-L30)), and [assistant-widget.tsx:129-130](../../src/features/assistant/ui/assistant-widget.tsx#L129-L130) answers the call with `state: "output-error"` and the error's message. An error counts as an answer, so step 9 sends the chat back. Step 11 takes only `"output-available"`, so `findBusinesses` is built without a location. Its instruction (line 72) then says not to call any business the nearest, to say the location wasn't available, and to give each one's address. `getUserLocation`'s description tells the model to still call `findBusinesses`.
- **The resident never answers the prompt.** The timeout in step 5 rejects after 30 seconds, and the same happens.
- **The resident sends another message instead.** The unanswered call stays in the history, and `ignoreIncompleteToolCalls: true` ([server.ts:71](../../src/features/assistant/server.ts#L71)) leaves it out of what goes to OpenAI, which rejects a tool call with no result.

## Having it do something

A resident sends "Mag-request ka ng Certificate of Residency para sa school, pickup." The message goes through steps 1-21 of [Asking for a form](#asking-for-a-form).

**1.** [server.ts:61](../../src/features/assistant/server.ts#L61) `asksForSubmittableForm` finds "request" and "residency", so the first step must call `getFormLink` or an action that does what a form does ([server.ts:77](../../src/features/assistant/server.ts#L77)). The model calls `submitDocumentRequest` with the document type, purpose and how to receive it.

**2.** [portal-actions.ts:21](../../src/features/assistant/tools/shared/portal-actions.ts#L21) The tool has no `execute`, so the stream ends there, as with `getUserLocation`.

**3.** [assistant-widget.tsx:118](../../src/features/assistant/ui/assistant-widget.tsx#L118) `onToolCall` loads the card with `previewPortalAction`. The typing dots show until it arrives.

**4.** [portal-actions.ts:15](../../src/features/assistant/actions/portal-actions.ts#L15) On the server, `prepareAction` checks that the user's role has this action and that the input fits its schema, then calls the action's `prepare`.

**5.** [resident.ts:74](../../src/features/assistant/portal-actions/resident.ts#L74) `prepare` checks the details with the form's own schema and gets the fee from Barangay Settings. It returns what the card shows, and a `run` that isn't called yet. An error here, such as a paid soft copy that needs a receipt, would answer the tool call with the reason instead, and the model would link the form.

**6.** [portal-action-card.tsx:99](../../src/features/assistant/ui/portal-action-card.tsx#L99) The card shows the purpose, how it's received and the fee, with **Not Now** and **Submit Request**.

**7.** The resident taps **Submit Request**. [assistant-widget.tsx:141](../../src/features/assistant/ui/assistant-widget.tsx#L141) The mutation is in the widget rather than the card, so it finishes even if the chat is closed.

**8.** [portal-actions.ts:36](../../src/features/assistant/actions/portal-actions.ts#L36) The server prepares the action again, since the first check was only for the card, and calls `run`, which calls `createDocumentRequest`, the same server action the form uses.

**9.** Back in the browser, the Document Request lists are refetched, and the tool call is answered with `{ outcome: "done", message }`. The card now says **Done**.

**10.** [assistant-widget.tsx:57](../../src/features/assistant/ui/assistant-widget.tsx#L57) The last step's call has an answer that isn't `"cancelled"`, so the chat is sent back. `describeOutcome` ([portal-actions.ts:8](../../src/features/assistant/tools/shared/portal-actions.ts#L8)) tells the model it was saved, and it says so in a sentence. The message is the same as before, but it isn't the last one anymore, so step 1 doesn't force the action again.

### When the resident doesn't confirm

- **Not Now** answers the call with `"cancelled"`. The card says nothing was changed, and the chat isn't sent back.
- **Sending another message** runs `closeUnansweredActions` ([assistant-widget.tsx:73](../../src/features/assistant/ui/assistant-widget.tsx#L73)), which marks the card as not confirmed. If the message was "oo sige", the model calls the tool again and a new card appears.
- **The connection drops while saving.** Nobody knows whether it was saved, so the model is told to have the resident check the page first.

## Other tools

Every other lookup tool runs on the server like `getFormLink` in steps 22-28 of the first flow, with its own `execute`. Each one looks something up, does any counting, arithmetic or date handling in code, and returns the result with an `instruction` and ready links for the model to copy. The [AI assistant](../ai-assistant.md) reference describes each one, and why it works the way it does.
