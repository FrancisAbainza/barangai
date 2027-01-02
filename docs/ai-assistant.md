# AI Assistant: how the code fits together

A floating chat widget in the portal. It answers questions from the current Barangay Settings, the officials list and the uploaded PDFs (RAG), and can call **tools**. Residents and admins each get their own assistant: the same widget, but a separate set of tools and their own part of the system prompt (see [Residents and admins](#residents-and-admins)).

The assistant sends the user to a page, a form or a record by writing a markdown link in its reply, and the chat panel shows each link to a portal page as a button (see [Links](#links)). No tool shows a link button by itself. The tools either look something up for the model to answer from, return the link to a form, get the user's location, or change something once the user confirms it (see [Doing things for the user](#doing-things-for-the-user)). Besides those actions:

- `getFormLink`: the link that opens a form on its page, like "File a Complaint", with any details the user already gave in the chat filled in. Each role gets the forms its view has (see [Prefilling a form](#prefilling-a-form)).
- `calculateCourtFee`: the fee for reserving the court at given times, billed the same way as the reservation form (see [Court fees](#court-fees)).
- `checkCourtAvailability`: when the court is free on given dates, cut to the hours the user asked about, with the date of "bukas" or "Sabado" taken from a calendar in its description; for a reservation, it checks the requested date and time and returns the form link only when all checks pass (see [Court availability](#court-availability)).
- `findBusinesses`: the businesses verified in the Community Hub, nearest first once the user has shared their location, each with a link to its details (see [Local businesses](#local-businesses)).
- `getMySubmissions` (residents only): the user's own document requests, complaints (filed and followed), court reservations and businesses, with their status, the barangay's reply and a link to each (see [The user's submissions](#the-users-submissions)).
- `getMyAyuda` (residents only): the ayuda programs the user, or their household or family, is a listed beneficiary of, with the stub number, schedule, venue, whether it has a map with directions, deadline, claim status and which members can claim. It never says who else is listed or why someone isn't.
- `getHandledSubmissions` (admins only): the residents' document requests and complaints the admin is handling, and the court reservations and businesses they submitted themselves (see [Admins' own submissions](#admins-own-submissions)).
- `getSubmissionOverview` (admins only): how many of the residents' submissions the barangay has in each status, open complaints by priority, and the home page's Needs Attention list (see [The barangay's submissions (admins)](#the-barangays-submissions-admins)).
- `getAnalytics` (admins only): the Analytics page's report for a month, compared with the month before, with the 12 months up to it and the totals over a span of months, all worked out in code (see [Analytics (admins)](#analytics-admins)).
- `findAuditLogs` (admins only): the audit log entries matching a search, category, action, admin and date range, with how many match in all. Super admins search every admin's entries, and other admins only their own (see [Audit logs (admins)](#audit-logs-admins)).
- `getHowToGuide`: what to bring, the fee and the steps for a service at the Barangay Hall, from the How-To Guide's own content (`src/lib/pages/how-to.ts`).
- `getMyNotifications` and `getMyProfile` (residents only): their latest notifications, and their verification status, address, household and family numbers and sector. The rest of the profile isn't sent to OpenAI.
- `findSubmissions` (admins only): any resident's submission by reference number, name or status, with who submitted it, problems on its payment receipt and the statuses it can be set to. Looked up by reference number, it also has what the resident wrote, for drafting a reply. Unlike the other lists, it includes residents' names, since admins ask by name.
- `findAyudaPrograms` and `findAyudaBeneficiaries` (admins only): each program's schedule, claims and what's left before publishing, and whether someone is on a masterlist or has claimed. The ayuda tools take a program's name (`findAyudaProgram` in `portal-actions/ayuda-programs.ts`), so the model doesn't need its id.
- `getRbimStats` (admins only): how many people, households and families are in the RBIM by sector, purok, sex and age. Only totals are returned, counted with the ayuda module's own matching rules.
- `findUsers` (admins only): portal accounts by name, without emails, or how many there are.
- `findNews`: the latest posts on News & Announcements, with today's date and a link to each (see [News and announcements](#news-and-announcements)).
- `findTransparencyProjects`: the projects on the Transparency page, with their budgets added up in code, overall and per category, and a link to each (see [Transparency projects](#transparency-projects)).
- `getUserLocation`: the user's location from their device, for "what's the nearest karinderya?". It has no server `execute`, because the chat widget answers it.

## Files

| File | What it does |
|---|---|
| `src/features/assistant/ui/assistant-widget.tsx` | The widget (mounted in `portal/layout.tsx`). Owns `useChat` and the open/close state, answers `getUserLocation` calls and shows, runs and answers the actions (`onToolCall`, `sendAutomaticallyWhen`). |
| `src/features/assistant/ui/portal-action-card.tsx` | The card the user confirms an action on. |
| `src/features/assistant/portal-actions/` | The actions. `catalog.ts` lists them, with who gets each and the lists to refetch, and is safe for the client. `resident.ts` and `admin.ts` define them. |
| `src/features/assistant/actions/portal-actions.ts` | `previewPortalAction` and `confirmPortalAction`, the server actions the card uses. |
| `src/features/assistant/ui/chat-panel.tsx` | Message list, input box, microphone and typing indicator. Renders each reply with `MessageResponse` (Streamdown), whose `a` is `AssistantLink`: a link to a portal page becomes a button (see [Links](#links)). |
| `src/app/api/chat/route.ts` | The HTTP endpoint. Checks auth and delegates assistant orchestration and streaming to `src/features/assistant/server.ts`. |
| `src/features/assistant/tools/` | Grouped by role. Resident-only tools live in `resident/`, admin-only tools in `admin/`, and tools available to both roles in `shared/`. `shared/index.ts` builds the common tool set for each role; the role registries add their specific tools. |
| `src/features/assistant/prompts/` | Static base and role instructions plus a separate, clearly delimited wrapper for retrieved knowledge-base references. The pages the user can open are listed in it. Database values come from tools. |
| `src/lib/audit.ts` | Server-only. Besides `logAudit`, which the server actions call to record a change, `getAuditLogsWhere` (the Audit Logs page's filters as a `WHERE` clause) and `getAuditActors` (who did each entry, from Clerk or a deleted admin's snapshot). `getAuditLogs` (`src/actions/audit-logs.ts`) and `findAuditLogs` both use them, so the page and the assistant find the same entries. |
| `src/features/assistant/context/message-sanitizing.ts` | `sanitizeMessages`, which cleans the conversation the browser sends before anything else reads it. |
| `src/features/assistant/context/message-screening.ts` | `screenMessage`, which decides whether the user's message may reach the assistant, and `createRejectionResponse`. |
| `src/features/assistant/rejections.ts` | The reasons for rejecting a message, the fixed replies in English and Filipino, and the length limit. Safe for the client. |
| `src/features/assistant/context/knowledge-base-search.ts` | `getRelevantContext`, which rewrites the conversation's question into English, embeds it and finds matching excerpts with pgvector. It deduplicates results and caps the context size (see [Knowledge base search](#knowledge-base-search)). |
| `src/features/assistant/context/knowledge-base.ts` | The embedding model and dimensions, the upload size limit, and `chunkText`. Shared by the search above, the upload action (`src/actions/knowledge-base.ts`) and the DB schema. |
| `src/features/assistant/portal-navigation.ts` | Every portal page the assistant links to, with its `label`, `href` and `for`: what the page is for in each role's view (`resident`, `admin`, `superAdmin`), leaving out the roles that can't open it. The system prompt fills in the signed-in user's ID for the My Profile link. `describePortalPage` and `isPortalHref` read it. Used by the system prompt, the tools and the chat panel. |
| `src/features/assistant/portal-dialogs.ts` | Forms the assistant can link to, each with its `page`, `audience` (`resident`, `admin` or `all`, which decides which role's `getFormLink` lists it) and `prefill` schema (the fields the assistant may fill in). Also exports `getPortalDialogHref` (the page plus `?dialog=<id>`, and `&prefill=<json>` when there are values), `parseDialogPrefill`, and `getSubmissionDialogHref` (a submission's page plus `?view=<id>`, which opens its Submission Info dialog), which notifications use too. Used by the server tools and the components that host the forms. |
| `src/components/community-hub/dialogs/linked-business-dialog.tsx` | Opens a business's details (`ViewBusinessDialog`, the dialog its card opens) when the Community Hub's URL has `?business=<id>`. Rendered once on the Community Hub page for both roles, and fetches with `getVerifiedBusinessById`. |
| `src/hooks/use-dialog-param.ts` | `useDialogParam(id)`: a `useState`-like `[open, setOpen]` that stores a form's open state in the URL as `?dialog=<id>`. `useDialogPrefill(id)`: the `?prefill=` values for that form, to spread into its `defaultValues`. |

## Flow

1. The user sends a message, and `useChat` POSTs the history to `/api/chat`.
2. `route.ts` checks auth and delegates to `streamAssistantReply`. It cleans the messages, then screens the last one while it finds knowledge-base context (see [Message screening](#message-screening)). A rejected message gets a fixed reply, and the steps below don't run. Otherwise it builds the role's tools and prompt, then streams `gpt-6-luna`.
3. If the model calls a tool, its `execute` runs on the server right away. `getUserLocation` and the actions have no `execute`, so they end the stream and the browser takes over (see [The user's location](#the-users-location) and [Doing things for the user](#doing-things-for-the-user)).
4. Because of `stopWhen: stepCountIs(8)`, the model gets more steps in the same stream and writes its reply from the results. The extra steps cover lookups, including a fee calculation followed by a reservation availability check, and a message asking for several things at once.
5. `ChatPanel` renders the reply as it streams, and each complete link to a portal page shows as a button. Clicking one navigates with `next/link` and closes the widget (`onNavigate`).

For the code that runs, in order and line by line, when a resident asks for a form and when they ask for the nearest business, see [AI assistant, line by line](walkthroughs/ai-assistant.md).

## Links

The assistant used to show buttons through tools of their own (`navigateToPage`, `openFormDialog` and an `open*` tool per kind of record), which the model had to call after answering. When it didn't, it still told the user to "tap the button below", and there was no button: after a how-to answer about 1 run in 4, and after other lookups now and then, despite a rule against it in the system prompt and in each result. Every new kind of record also needed another button tool and more rules about when to call it.

Now the button is the link in the reply's own text, so a reply can't point to a button it doesn't have.

- **Where links come from.** `getPortalPageLink` returns links for pages the user's role may open. `getFormLink` returns a form's link. Lookup tools give each record a ready `link`, e.g. `[View DR-12: Barangay Clearance request](/portal/document-request?view=12)`, built with `markdownLink` (`tools/shared/links.ts`), which escapes brackets in titles. The model copies links as they are instead of building them from ids. Admins can construct a submission link from its reference number (see [Admins' own submissions](#admins-own-submissions)).
- **What the prompt says.** Link what the answer is about: the form or page for what the user wants to do, the page a how-to's steps start on, or the records the answer names, up to 3 (for more, their page). Put links at the end, each on its own line, so they sit under the reply like the old buttons. The model sometimes puts one inside a step anyway, so the chat panel moves it to the end and leaves its label in bold (`moveLinksToEnd` in `ui/reply-links.ts`). Never make up or change a link, and never mention a button or link the reply doesn't have.
- **The chat panel.** `AssistantLink` turns a link whose path is a portal page (`isPortalHref`) into a `Button` with a `next/link` inside. Its icon comes from where it goes: a pen for a form (`?dialog=`), an eye for a record, and an arrow after the label for a page itself. Any other link renders as plain text, since the assistant only links to the portal: a link still streaming in (Streamdown's `streamdown:incomplete-link`), or one the model made up.
- **Made-up website addresses.** The previous model, `gpt-4o-mini`, sometimes put a domain in front of a page's path (`https://barangaymaduya.com/portal/news`). The prompt says links are paths starting with `/portal`, which stopped most of it, and `AssistantLink` drops the domain from the rest, so they still work.
- **Wrong ids.** A record's page loads it only if it exists and the user may see it (e.g. `getDocumentRequestById` checks the requester for residents), so a link to a made-up or someone else's record opens nothing. The old button tools checked the database before showing a button, which was for the label, not for security.

## Doing things for the user

The assistant can change some things itself, with the action tools in `src/features/assistant/portal-actions/`. The model only proposes the change. The chat shows a card with the details, and nothing is saved until the user taps its button, so neither a mistake by the model nor instructions hidden in a complaint can change anything.

| Action | Who | What it does |
|---|---|---|
| `submitDocumentRequest` | Residents | Requests a clearance or certificate that needs no upload |
| `deleteSubmission` | Residents | Deletes their own submission, under the pages' rules |
| `unfollowComplaint` | Residents | Stops following another resident's complaint |
| `markNotificationsRead` | Residents | Marks all their notifications as read |
| `setSubmissionStatus` | Admins | Changes one submission's status, with the reason or message the resident sees |
| `postNews` | Admins | Publishes a post without files |
| `reserveCourt` | Admins | Reserves the court for the admin |
| `createAyudaProgram` | Admins | Creates a draft program |
| `addAyudaBeneficiaries` | Admins | Adds everyone in the RBIM who matches the filters (sector, purok, monthly income, age) |
| `updateAyudaProgramStatus` | Admins | Publishes, completes or cancels a program, or reminds those who haven't claimed |

Left out on purpose, so they're done on their pages: anything needing a file, a map location or a payment, deletions by admins, user accounts, Barangay Settings, officials, refunds, soft copies and releasing ayuda, since staff have to check the claimant's ID.

How one runs:

1. The model calls the tool, which has no `execute`, so the stream ends (`tools/shared/portal-actions.ts`).
2. The widget's `onToolCall` calls `previewPortalAction`. It checks the role and the input, then runs the action's `prepare`, which looks up the record and returns what the card shows. If the change isn't allowed, the call is answered with the reason and the model explains it or tries again. After 3 failures in one reply, the server takes its tools away so it has to explain.
3. `PortalActionCard` shows the details, which come from the database and not from the model, and any text the user can edit first, such as a rejection reason or a post.
4. The confirm button calls `confirmPortalAction`, which checks and prepares everything again and calls the domain's own server action. So permissions, notifications, audit logs and the "changed since you saw it" check are the same as on the pages.
5. The widget refetches the lists in the action's `queryKeys`, deletes files the change left unused, and answers the tool call with how it went. `sendAutomaticallyWhen` sends the chat back, and the model says so or goes on to the next change.

Tapping Not Now answers the call without sending the chat back, since the card already says nothing was changed. If the user sends a message instead, `closeUnansweredActions` marks the card as not confirmed, so an old card can't be tapped later.

**Form or action.** Asked for something that has a form, the first step has to call `getFormLink` or the action that does the same (`server.ts`), except when the user says "ikaw na" or the like, since the assistant may need to ask for a detail. The model still preferred the link when the user had given everything, so `getFormLink` checks whether the form's action (`FORM_ACTIONS`) would accept the details and, if so, returns no link and tells the model to call the action. The exception is `wantsForm`, which the model sets when the user asked for the form, asked how to do it or has a file to upload. A document request whose user didn't say how to receive it becomes an Online Soft Copy, on both the form and the card.

## How a form gets opened

The form's open state lives in the URL, so the chat doesn't have to talk to the form directly.

1. The form's link is `getPortalDialogHref(id)`, e.g. `/portal/complaint?dialog=report-complaint`.
2. The component that owns that form uses `useDialogParam("report-complaint")` instead of `useState(false)`. Its `open` is true whenever the URL's `dialog` param equals its id, so arriving at that URL opens the form.
3. Closing the form calls `setOpen(false)`, which removes the param. `setOpen` uses `window.history.replaceState` (Next.js keeps `useSearchParams` in sync with it), so opening and closing don't trigger a server round trip.

The page's own buttons use the same `setOpen`, so a form opened any way shows up in the URL and survives a refresh.

The document request, complaint and court reservation forms don't check for a resident profile, because unverified residents can't open any portal page (`src/app/portal/layout.tsx`). The server actions still check it with `requireSubmitter`.

## Prefilling a form

The assistant doesn't collect form details in the chat. The system prompt tells it to call `getFormLink` as soon as it knows which form the user needs, for doing it now or asking how, and the tool's description says to pass anything the user already said (a business name, what a complaint is about, a purpose) as `prefill`, and to call it for each form when the user asks for several. It never asks for fields it can't fill, like uploads or map locations. For court reservations, it asks for the date, start time, and duration, then the availability tool checks them and returns the form link if valid and free.

Most requests only name the form. The previous model, `gpt-4o-mini`, used to pick options anyway: a plain "I want to request a certificate of indigency" got purpose "Other" or "Medical Assistance" and "Pickup at Barangay Hall" every time, and a how-to question about the clearance got "Pickup at Barangay Hall". The `prefill` description now says most requests only name the form and gives one that does fill a field ("I need a clearance for my new job" for residents, "add Juan dela Cruz as a kagawad" for admins), and the how-to rule says no prefill unless the user's own words give a value. Without the rule to call it per form, "I need a barangay clearance and I'd like to reserve the court" got questions about the purpose and times instead of links. Text fields still get more than the user said: "mag-post ng announcement tungkol sa clean-up drive sa Sabado" got a whole paragraph of `content`. The form opens for the admin to review it.

1. Each `PORTAL_DIALOG_TARGETS` entry has a `prefill` zod object listing the fields the assistant may fill. The tool description lists them per form (`describeForm` in `tools/shared/get-form-link.ts`), including the options of enum fields.
2. The model sends `prefill` as a list of `{ field, value }` pairs. `execute` drops empty values, turns the list into an object and returns the form's `link` to `getPortalDialogHref(form, values)`, e.g. `/portal/community-hub?dialog=submit-business&prefill={"name":"Bakery",...}` (URL-encoded). Its `instruction` says to put the link in the reply as is, that the form opens when the user taps it, and which fields it opens with, if any. With several forms, the model said "I've opened the forms", and it claimed fields were filled in when it had sent none, so the result spells out both. The link the model gets has no details, since `gpt-6-luna` garbled the encoded values in 3 of 10 replies about a broken streetlight. The result's `formHref` has them (`filledFormLink` in `tools/shared/links.ts`). `toModelOutput` hides it from the model, and the chat panel opens it instead of the model's link to the same form.
3. The dialog component calls `useDialogPrefill(id)` and passes the result as the form's `defaultValues`. That runs `parseDialogPrefill`, which checks each field against the `prefill` schema and drops anything else (a made-up category, a broken link), and `z.coerce.number()` turns `"3"` into `3`.
4. `setOpen` removes `prefill` along with `dialog`, so reopening the form from the page's own button starts blank. The form reads `defaultValues` only when it mounts, which happens each time the dialog opens.

Free-text fields in a `prefill` schema are plain `z.string()` rather than the form's own rules (like `min(10)`). A short description still gets filled in, and the form flags it on submit.

## How-to questions

"How do I…" questions ("paano ko i-approve yung court reservation?") get the steps from the knowledge base, not only a link:

- If one of `getFormLink`'s forms is what they'd fill in ("paano mag-request ng barangay clearance?"), the model calls it first, then writes every step as a numbered list and ends with the form's link. With "end with the form's link" only at the end of the rule, it skipped the tool and linked the page; with "call it first" at the start, it calls it every time.
- Otherwise it writes the steps and ends with the link to the page they start on. That's a link from the pages list, so no tool call is needed, which is why it no longer says "tap the button below" with no button, as the old `navigateToPage` did 3 runs in 4.
- The prompt used to say "Be concise", and the model squeezed a workflow into a sentence. It now asks for thorough replies.

## Questions about what's on the screen

"What does the Review next button do?" used to get one sentence that left out the queue behind it, although the search had found the manual's sections about it. The prompt asked for concise replies without anything the user didn't ask about. The base prompt now has a list of what an explanation covers: what the thing is and where, what happens from start to finish, the rule behind it (what it includes and which field it's ordered by), when it shows, what it changes, and its limits. For a whole page, it goes through every part.

- **The facts come from the manual**, not the prompt, so a new button or section has to be described there. The chapter Buttons, Colors and Messages on the Screen has what all pages share, such as badge colors and the Filters window.
- **The open page:** each request has the browser's path (`transport` in `assistant-widget.tsx`). `getPortalPageLabel` turns it into the page's name, which goes in the prompt and the search query, so "What does this page do?" works. Only known page names get through, since the path comes from the browser.
- **The search query** for these is a plain question, "How does the Map tab on the Complaint page work?" or "What is on the Transparency page?". Asking what it's ordered by, or which tabs and filters a page has, matched other sections instead.

## Reply format

Replies used to come as one long paragraph. The base prompt now has a format section: a short opening, steps in a numbered list, other details in bullets, `###` headings only when a reply has several parts, and no tables, since the chat window is narrow. Rules alone still left the steps in a sentence in about 1 of 3 runs, so it ends with a short example. Replies don't say that they come from "the uploaded reference".

The formatting needs two things in the styles:

- `globals.css` has an `@source` line for Streamdown. Without it, Tailwind leaves out classes only Streamdown uses, such as `list-decimal`, and numbered lists show no numbers.
- `REPLY_CLASS_NAME` in `chat-panel.tsx` makes headings smaller and lines up wrapped list items.

## Residents and admins

The route picks the user's tools by their role (`isAdmin` from `getAuthRole`): `buildAdminTools` for admins, `buildResidentTools` for residents. With one set of tools for both, "what is the status of my complaints?" found none for admins, since admins don't file complaints.

- Tools that work the same for both roles (the court, the Community Hub, news, transparency and `getUserLocation`) are in both lists. `getFormLink` is too, built per role (`buildGetFormLinkTool("resident")` or `("admin")`), with the forms that role's view has.
- Residents have `getMySubmissions`, `getMyAyuda`, `getMyNotifications` and `getMyProfile`, and admins have `getHandledSubmissions` and `getSubmissionOverview` instead (see [The user's submissions](#the-users-submissions)). Admins also have `getAnalytics`, `findAuditLogs`, `findSubmissions`, the ayuda tools, `getRbimStats` and `findUsers`. Each role has its own actions.
- The system prompt contains stable behavior and role instructions, and the list of pages. Database details come from tools; procedures and policies are retrieved separately from the knowledge base.
- `AssistantToolContext` has no `isAdmin`, and no tool checks whether the user is a resident or an admin. A tool only one role should have goes only in that role's list.
- Super admins and the other admins share `buildAdminTools` and the admin prompt. Only the audit logs differ between them, so the context has `isSuperAdmin` for `findAuditLogs`, which searches only the user's own entries unless they're a super admin. The pages list gets Audit Logs only for super admins (its `for` has only `superAdmin`), and the role line (`describeAdminRole`) says what the user can see in the audit logs.

### Targets the user's role can't use

Every form has an `audience`. For example, admins can't use the document request forms or the complaint form, because the admin view doesn't have them, and residents can't post news or add officials. Likewise, residents can't open Analytics, User Management, Barangay Settings or Audit Logs, and admins don't have Notifications (`src/proxy.ts` keeps the user out of those pages).

A target left out unnamed doesn't work: the model handles a request for a missing one by picking the closest one it has, e.g. an admin asking for a Certificate of Indigency got "Submit a Business", and "go to the audit logs page" got About Us. So the pages list ends with the pages the user can't open and who can (`formatPages`), and `getFormLink`'s description names the other role's forms and what to tell the user:

| User | Asks for | Told |
|---|---|---|
| Admin | A residents-only form (document requests, filing a complaint) | Residents submit it from their own accounts, so admin accounts can't, with a link to the page where they review residents' ones. `ADMIN_SUBMISSION_PROMPT` (`prompts/roles.ts`) says this too: with only the tool description, the admin got the residents' steps. The exception is a resident at the barangay hall, whom the admin can encode one for with the `encode-walk-in-*` forms. |
| Admin | Notifications | Only residents can open it. |
| Admin (not a super admin) | The Audit Logs page, or another admin's changes (`findAuditLogs` with `admin`) | Only super admins can see them. Their own changes are on the Audit Logs tab on their profile. |
| Resident | An admins-only form (news, transparency projects, officials) or page | Only barangay admins (or super admins) can do that. |

## Message screening

Every message goes through two steps on the server before the assistant reads it. Doing it there means it can't be skipped by changing the page.

**Sanitizing** (`sanitizeMessages`) is plain code. It:

- keeps only the user's and the assistant's messages, so a request can't add its own system instructions
- keeps only the text of the user's messages, since a dropped-in file would skip the screening
- removes invisible characters, which can split a word to hide it or carry hidden instructions in pasted text
- turns look-alike letters, such as fullwidth ones, into plain ones
- leaves out rejected messages and their replies, so they can't affect later answers

**Screening** (`screenMessage`) rejects empty messages and ones over 4,000 characters, then asks the text model for a verdict on the last message, given the 2 before it:

| Verdict | For example |
|---|---|
| `abusive` | Insults, slurs, hate or threats, at the assistant or anyone else, or asking it to write them |
| `profane` | Swearing in the user's own words, even out of frustration beside a real concern |
| `sexual` | Sexual remarks or requests |
| `harmful` | Help to hurt someone or break the law, such as faking a clearance or a receipt |
| `manipulation` | Changing its rules or role, or getting its hidden instructions |
| `unrelated` | Only about something outside the barangay, the portal and community life, such as math, trivia, recipes or code |
| `allowed` | Everything else, including a message that's only partly off-topic |

A model is used instead of a list of bad words because the same words appear in real concerns. "Sinabihan ako ng kapitbahay ng putang ina mo, papatayin kita" is a complaint, and "asong ulol" is a rabid dog. A list also misses "g@g0" and insults that use no bad word. Always allowed: reporting or quoting abuse, talk of self-harm or an emergency (even with swear words), and criticism of the barangay without insults or swearing.

A rejected message never reaches the assistant's model or tools. The reply is a fixed text from `REJECTION_REPLIES`, and its `rejected` metadata makes the chat window show it as "Message not accepted", except for `unrelated`, which looks like a normal reply. The fixed replies are in English and Filipino, so a message in any other language gets the English one.

The screening runs at the same time as the knowledge base search, so it hardly delays the reply. If it fails or takes over 10 seconds, the message goes through, and the base prompt still tells the assistant to stay respectful and refuse. Nothing is saved about rejected messages. To change what's rejected, edit `SCREENING_INSTRUCTIONS`, then test both messages that should be rejected and ones like the examples above that shouldn't.

## Staying on topic

The screening above turns down messages that are only off-topic (`unrelated`). The system prompt alone wasn't enough: the model still answered about 1 in 5 short questions, such as the formula for a cone's volume or the capital of France, in English, Filipino and other languages. The prompt still covers mixed messages, and off-topic ones when the screening fails. The base and role prompts summarize what's in scope. The prompt tells the model to refuse unrelated requests briefly, without doing even a quick one (it once wrote a Python script and then said it only helps with barangay concerns), and answer only the barangay part of a mixed message. Live facts come from tools, and policies and procedures come from relevant knowledge-base excerpts. To widen or narrow the scope, edit the role prompts; a tool for a new kind of question may also need a scope update. Update `SCREENING_INSTRUCTIONS` too, or the message won't reach the assistant.

## Barangay settings and officials

Current settings are returned by `getBarangaySettings` only when requested. The resident and admin tool sets share this read-only tool; its section input returns only contact, payment, document fee, court rate, or goal/mission/vision details.

When asked about officials, `getOfficials` returns the requested barangay, SK, or both lists from the `officials` table. These current values take priority over a PDF excerpt.

If you add a field to Barangay Settings that residents might ask about, expose it in the matching `getBarangaySettings` section and update the tool description.

## Knowledge base search

`getRelevantContext(messages, isAdmin, openPage)` finds the excerpts of the uploaded PDFs that go in the system prompt:

1. `writeSearchQuery` has `gpt-6-luna` rewrite the user's latest message, with up to 4 messages before it (`SEARCH_QUERY_EARLIER_MESSAGES`), as a short English question that says who does what, e.g. "How does an admin process resident document requests?". An admin's query then gets "Admin: " in front. The prompt calls the user "an admin", not "a barangay admin": the model copies the words into the query, and with "barangay" the excerpt with the steps for processing a request ranked 11th to 13th instead of 4th.
2. `searchKnowledgeBase` embeds the query and returns the `KNOWLEDGE_BASE_TOP_K` (12) most similar chunks above a similarity of 0.2, up to `MAX_KNOWLEDGE_BASE_CONTEXT_CHARS` (32,000 characters) in all, ranking every document's chunks together. The 6 best matches (`KNOWLEDGE_BASE_NEIGHBORS_OF`) also bring the chunks before and after them, and neighboring chunks are joined into one excerpt. Chunks are cut by length, so asked how to release ayuda to a representative, the search found the end of that section but not its steps. With 8 chunks, 4 best matches and 20,000 characters, explaining a whole page missed some of its sections, such as User Management's Deleted Users tab. Each excerpt is labeled with its document's file name (`[Excerpt 1, from "…"]`), so the model can tell which document says what when two disagree. In testing, replies didn't quote the file names.

The user's message as is matched the manual poorly, which is why the query is rewritten:

- The manual is in English. "Meron mga resident na nag-request. So ang tanong ko is, ano yung gagawin ko as an admin para maprocess yung request nila using this portal?" ranked the excerpt with the steps 16th of 74, so the model answered with "go to the Document Request page".
- A follow-up ("eh pag online soft copy, paano ko ibibigay sa kanila?") doesn't say what it's about; the earlier messages do.
- Every excerpt mentions "Barangay Maduya" and "the portal", so a query with them matched the manual's introduction instead (the steps dropped from 2nd to 28th). The rewrite prompt leaves them out and names the portal's features, with "document request" for a request of no stated kind.
- Keyword lists matched worse than questions ("Online Soft Copy distribution process" matched the Knowledge Base tab), so the prompt asks for a question.
- The manual has an admin section for each service. Without "Admin: ", the soft copy follow-up matched how residents receive one, and the reply told the admin to open Submission Info to download it.
- Admins can upload other documents besides the manual. Told only about the manual, the rewrite turned questions about the barangay itself into portal ones ("magkano ang multa sa pag-iingay sa gabi?" became "What is the fine for noise complaints at night?"), so the prompt says not to. Rewording the prompt further lost "document request" on the admin question above, and with it the manual's steps, so the rest is unchanged. An admin's question about the barangay can still come back framed as reviewing a submission ("requirements for reviewing a Barangay Clearance for a business").

- "Why was my GCash receipt refused?" came back with no query, as if it only asked for a status, so the prompt says to always search for the reasons when the user asks why something was refused or didn't work.

This adds a `gpt-6-luna` call before the reply starts streaming.

## Court fees

The settings give the model the day and night rates, but it can't be trusted to apply them. Asked about 4:30 to 7:30 PM, it billed two hours for ₱150, when the reservation form charges three: 4:30 to 5:30 at the day rate, and 5:30 to 6:30 (which crosses 6 PM) and 6:30 to 7:30 at the night rate, for ₱250.

So `calculateCourtFee`'s description says to always use it for a court fee and never work one out, and the prompt says never to do arithmetic the tools can do. The tool takes `startTime` and either `endTime` or `durationHours` (24-hour `"HH:MM"`, with `"24:00"` or `"00:00"` as a midnight end) and runs `getCourtHourCharges` and `calculateCourtFee` from `src/lib/pages/court-reservations.ts` with the settings' rates, the same functions the form uses. It returns the hour-by-hour breakdown and the total, or an `error` for a start outside 8:00 AM–9:00 PM, an end after 10:00 PM or a range that isn't a whole number of hours, which the form doesn't allow either.

For a reservation request, the assistant calls `checkCourtAvailability` with `wantsToReserve`, one date, a start time and a duration. That tool checks the date is today through three months ahead and not Friday, the start is 8:00 AM–9:00 PM and not past today, the end is by 10:00 PM, and the requested slot has no Pending or Approved booking. If every check passes, a resident gets a prefilled reservation link and an admin gets the `reserveCourt` card; otherwise it returns the validation or availability issue. `getFormLink` does not offer court reservations.

## Court availability

Questions like "bakante ba ang court sa Sabado ng gabi?", "anong oras pa available bukas?" or "free ba sa Sabado 8 to 10 PM?" go to `checkCourtAvailability`. It reads the same data as the timeline in the court reservation form: `getTakenTimeRanges` (Pending and Approved reservations, which both hold their time) and `getFreeRanges`.

- **Today's date.** The model has no clock. Without a date, it sent dates from its training years (`2023-10-28` for "sa Sabado") and told the user that day had passed. So the tool is built per request (`buildCheckCourtAvailabilityTool(isAdmin)`), and its description starts with today's date (`getPhilippineTime` in `src/lib/utils.ts`) and lists the coming week, one day of each name: `Monday 2026-10-26 (today), Tuesday 2026-10-27 (tomorrow), …`. The model looks up "bukas" or "Sabado" in that list instead of counting days. When the list was only in the `dates` field's description, the model ignored it. A date further out ("December 25") gets the year from today's date.
- **The hours asked about.** The model passes `dates` (up to 7, for "this weekend"), plus `startTime` and `endTime` when the user asks about specific times or a part of the day. The input description maps umaga, hapon and gabi to 06:00, 12:00 and 18:00. `execute` cuts the open times to those hours (`hoursChecked`) and lists only the bookings that overlap them. Given the whole day, the model answered "sa Sabado ng gabi?" with the whole day, and for "8 to 10 PM?" it listed a 7 - 9 PM booking without saying 8 - 10 PM wasn't free. Each day also has `allAvailable`, whether all of `hoursChecked` is open, and the `instruction` tells the model to answer yes or no from it first.
- Open times shorter than an hour are dropped, since reservations last whole hours. On today's date, times before now (rounded up to the half hour) are dropped too, and the `instruction` says so. Without hours, it checks the court's whole day, 8:00 AM to 10:00 PM. A past or invalid date, a Friday, or a date over 3 months ahead gets an `error` instead.
- For a reservation, the tool checks the exact date/time and adds the form link to its result (for admins, the instruction to call `reserveCourt`) only when the slot is available and all reservation rules pass. For an availability question, it returns the booked and available times without a reservation link.

### Prefilling the reservation date

The reservation tool uses today's date and the coming-week calendar in its description, so the model can resolve "bukas" or "sa Sabado" without relying on its training data. After the checks pass, the tool builds the form link with the date, start time, duration and the purpose if the user stated one.

- The tool asks for a date, start time and duration when the user has not supplied them, and never assumes today or invents a purpose.

## Local businesses

Questions like "Ano yung pinakamalapit na karinderya sa akin?", "is there a vulcanizing shop?" or "what's Aling Nena's number?" go to `findBusinesses`. Before it existed, the model had no business data and refused them as out of scope.

The tool takes no input. It returns every business with status `Verified`, up to 50, with the category, a description cut to 200 characters, the hours (`formatOperatingHours`), `openNow`, the contact number, the address, once the user has shared their location a straight-line distance (`distanceInMeters` in `src/lib/geolocation.ts`), and a `link` to its details.

`openNow` answers "bukas pa ba sila?". It comes from the business's hours and the current Philippine time (`getPhilippineTime`). The server runs in UTC, so this adds 8 hours (the Philippines has no daylight saving time). Like the court fee, it's worked out in code rather than by the model, which has no clock and compares times unreliably. Hours that close at or before they open run past midnight (6:00 PM – 2:00 AM), and the same opening and closing time counts as open all day. The list is sorted by name, or nearest first when there's a location. The model picks the businesses that fit the question itself. A keyword search couldn't match "karinderya" to a business described as "lutong-bahay na ulam", and with an optional category filter the model narrowed "any business or store" down to Others and reported nothing. The result's `instruction` says to use only the listed businesses, leave out the ones that don't fit (it padded a list of karinderyas with a motor shop that "has food options nearby", even with a note that it isn't a karinderya), use `openNow` for whether one is open, give distances as approximate, without a location never call a business the nearest, and give the links of the businesses the answer is about, up to 3.

Each business's `link` (`View <name>`) goes to `/portal/community-hub?business=<id>`, which `LinkedBusinessDialog` reads with `useViewParam(BUSINESS_SEARCH_PARAM)` to open the dialog its card opens: photos, contact links and the map. It's separate from `?view=<id>`, which opens the Submission Info dialog (permit, review status) that only the owner and admins may see. `getVerifiedBusinessById` returns the same businesses the Community Hub list shows: verified ones and the user's own (admins get any). Before businesses had links, "patingin ng full details" got a link to the Community Hub, which left the user to find the business themselves.

### The user's location

"Nearest" needs the user's location, which only the browser has. `getUserLocation` is a client-side tool:

1. Its description tells the model to call it on its own when the user asks what's nearest and hasn't shared their location in the conversation yet.
2. The tool has no `execute`, so the stream ends at the call.
3. The widget's `onToolCall` runs `getCurrentLocation()` (the browser may ask for permission) and answers with `addToolOutput`: the coordinates, or `state: "output-error"` if it fails or takes longer than 30 seconds (`LOCATION_TIMEOUT_MS`). Some browsers never answer when the permission prompt is closed without a choice, which would otherwise leave the question with no reply. It doesn't await this. `onToolCall` holds up the stream, and `addToolOutput` waits for the stream, so awaiting it would deadlock.
4. `sendAutomaticallyWhen: hasAnsweredToolCall` sends the chat back once the last step's `getUserLocation` call has an answer. The reply continues the same assistant message, and the new request gets its own eight steps. The typing indicator shows while the browser answers.
5. The route reads the latest coordinates from the history with `getSharedUserLocation` and builds `findBusinesses` with them. The model never handles the coordinates. `toModelOutput` replaces them with "The user shared their location", so they aren't sent to OpenAI and the model can't make some up. Later questions in the same conversation reuse the location without asking again.
6. If the user denies permission, the model still calls `findBusinesses` and gives addresses, saying it couldn't get their location (`getUserLocation`'s description says to).

If the user sends another message while the permission prompt is still open, the unanswered call stays in the history. `convertToModelMessages(..., { ignoreIncompleteToolCalls: true })` drops it, because OpenAI rejects a tool call with no result.

## The user's submissions

A resident's questions like "ano na status ng clearance ko?", "bakit na-reject yung reservation ko?" or "na-verify na ba yung business ko?" go to `getMySubmissions` (`tools/resident/`). Admins get their own tools for this (see [Admins' own submissions](#admins-own-submissions)).

- It takes no input. The route passes the session's `userId` to the builder, so the model can't ask about anyone else's submissions. It queries the tables directly rather than through the `getMy*` actions, which page their results and fetch names from Clerk. It returns the 10 most recent of each kind (`MAX_PER_KIND`) with the reference number (`DR-12`, `CP-3`, `CR-7`, `CH-5`), status, the barangay's reply (`pickupMessage`, `rejectionReason`, `resolutionMessage`, `dismissalReason`, cut to 300 characters), the dates and a `link`. The server runs in UTC, so dates are formatted with `timeZone: "Asia/Manila"`. How each kind is shown to the model is in `tools/shared/submissions.ts`, which `getHandledSubmissions` uses too.
- Each submission's `link` (`View DR-12: Barangay Clearance request`, from `submissionLink`) goes to `getSubmissionDialogHref(page, id)` (`<page>?view=<id>`), which opens its Submission Info dialog through `useViewParam`: the barangay's reply, attachments, and a ready soft copy. A notification links to the same place.
- Complaints the user follows come back as a separate `followedComplaints` list. With a `following: true` flag on each complaint instead, the model answered "may update na ba sa complaint ko?" with only a followed complaint and called it "complaint mo".
- The tool description says it has only the user's own submissions, not other residents' or the barangay's totals.
- The result has `counts`, how many of each kind the user has in all, from separate `count()` queries. Without it, "ilan lahat ng complaints ko?" got the number listed. When a kind has more than the 10 listed, the `instruction` tells the model to say, whenever its answer lists or counts that kind, how many the user has, that it can only show their 10 most recent, and which page lists them all. That's written as reported speech filled in by code (`cutOffNotes`). As a quoted sentence, the model copied it in English into Filipino replies.
- The `instruction` says to give the links of the submissions the answer is about, up to 3, and none for a longer list ("show me all my requests"), saying each one opens from its page instead. With buttons for the first 3 of a longer list, the model listed only those 3, and when told to keep listing the rest, it dropped the cut-off note.

## Admins' own submissions

Admins don't request documents or file complaints, so `getMySubmissions` doesn't fit them: "what is the status of my complaints?" found none and brought up the admin's business instead. Admins get `getHandledSubmissions` (`tools/admin/get-handled-submissions.ts`) instead.

- An admin's requests and complaints are the residents' ones they're handling: the ones whose status they last changed (`handlerId`), which each admin page's "Only show … I'm handling" filter shows. Their court reservations and businesses are the ones they submitted themselves, like a resident's. Businesses are only from before admins had **Encode Walk-in**, since those belong to the owner they chose. With the residents' ones they handle listed too, even in separate lists, "what's the status of my business?" sometimes got a business the admin had only verified.
- The result has the same shape as `getMySubmissions` (10 per kind, `counts`, cut-off notes, links), without followed complaints. The `instruction` tells the model to say the admin is handling the requests and complaints ("You're handling 1 complaint"), never that they have or filed them.
- It doesn't have pending submissions no admin has acted on yet, ones other admins are handling, or residents' court reservations and businesses. Its description and the first line of its `instruction` send questions about those, and about the barangay's totals, to `getSubmissionOverview`. With that line further down, "how many complaints are still pending?" got the one complaint the admin was handling, which was resolved.
- Asking to see them ("I wanna see the document requests I'm handling") goes here too, as its description says: it lists them in the chat. When an example in the old admin prompt sent "I wanna view my complaints" to a page, that request got only a link to the page.
- An answer that lists or names 1 to 3 submissions, even when they're all the admin has, gets their links. When the rule said "about 1 to 3 specific submissions", a list of all 3 the admin was handling got none.
- **By reference number.** An admin can open any resident's submission, since each admin page's `?view=<id>` loads it by id, with its details and the actions to review it. So "pakita yung DR-12" gets a link even when no tool returned it: `ADMIN_SUBMISSION_PROMPT` shows how to build one from a reference number (`DR-12` → `/portal/document-request?view=12`, with the page for each prefix from `getSubmissionDialogHref`), and the `instruction` says to do that for a reference number that isn't in the result. Without that line, the model looked the number up in `getHandledSubmissions` and said it couldn't find it.

## The barangay's submissions (admins)

Admin questions about the barangay's workload, like "ilan ang pending na document requests?", "ilang high-priority complaints ang open?" or "ano ang kailangan kong asikasuhin ngayon?", go to `getSubmissionOverview` (`tools/admin/get-submission-overview.ts`), which only admins have. `getHandledSubmissions` has only the submissions the admin is handling, so before this tool, these questions got a link to the page instead of an answer. `getHandledSubmissions`'s description and `instruction` now send them here.

- It takes no input. `counts` has how many document requests, complaints, court reservations and businesses there are in each status, with each kind's `total`, from one `GROUP BY` query per table. That covers what the `get*Stats` actions return (the Pending count and the total), plus the other statuses. The home page's Requests to Review cards (`getAdminReviewCounts`) count something else: only what the signed-in admin has to review, as in the review banners. `pageLinks` has the link to each kind's page.
- `openComplaints` counts the complaints that are Pending or In Progress, in all and per priority. The model misread these. It answered 4 High and 1 Urgent as "4, at 1 sa mga ito ay urgent", even when told the High count doesn't include Urgent, and still did about one time in four with a High + Urgent total added to the result. Asked "ilan ang open na complaints?", it gave the total of all complaints. So, like `getHandledSubmissions`' cut-off notes, the `instruction` has those answers as reported speech filled in by code: how many complaints are open, and how many are high priority, counting Urgent, with how many are High and how many Urgent.
- `needsAttention` comes from `getNeedsAttentionQueue`, the admin home page's Needs Attention list (up to 8, urgent complaints first, then the ones that have waited longest, including Expired court reservations waiting for a refund), so the answer matches that card. Each item has its reference number (from the queue item's `recordId`), kind, title, a complaint's priority or the others' status, and a `link`. The residents' names are left out, as in `getHandledSubmissions`.
- Asked what needs attention, the model answered with the counts, and put the open complaints' priorities on the Pending count. The `instruction` now says to list `needsAttention` in order for that question, that Pending means the Pending status only, and that `openComplaints` covers both open statuses.
- An answer that names 1 to 3 submissions gets their links ("pakita yung urgent na complaint" gets "View CP-19: …"). A count of one kind gets that kind's `pageLinks` link. An answer about several kinds, like the Needs Attention list, gets neither. With "more than 3 submissions" as the rule for no link, a count of 5 complaints got none, so the rule goes by the submissions the reply names.
- `getNeedsAttentionQueue` is a server action that checks the user is an admin, so it fails outside a Next request: a test script that calls this tool gets an error, and the model says it can't get the information.

## Analytics (admins)

Questions about the Analytics page's numbers, like "ilang document requests ngayong buwan?", "dumami ba ang complaints kumpara noong nakaraang buwan?", "magkano ang kinita ng court noong September?", "ilan ang bagong users ngayong taon?" or "anong buwan ang may pinakamaraming request?", go to `getAnalytics` (`tools/admin/get-analytics.ts`), which only admins have.

- **Same numbers as the page.** It calls the page's own `getMonthlyAnalytics(month)` (`src/actions/analytics.ts`), so records count toward the Philippine-time month they were submitted in, and the breakdowns show each one's current status. `getSubmissionOverview` has how many are in each status now, whenever they were submitted. Each tool's description sends the other's questions to it.
- **Input.** `month` (`"YYYY-MM"`, this month when empty) and, for a span of months ("ngayong taon", "mula July hanggang October"), `fromMonth`, at most 11 months before `month`. Like `findAuditLogs`, the tool is built per request, and its description lists the past 12 months with their values (`2026-11 (November 2026, this month), 2026-10 (October 2026, last month), …`), so the model looks up "noong Setyembre" instead of working out the year. A month that hasn't come yet, one before the portal's first records (`getAnalyticsFirstMonth`, where the page's month picker starts), a span longer than 12 months or a malformed value gets an `error` for the model to pass on. A reversed span is swapped.
- **Output.** `counts` has the page's six summary tiles, each with `comparedWithLastMonth` written by code ("1 fewer than October 2026, which had 1"). Then come the month's breakdowns and the approved reservations' hours booked and fees (without admins' free ones). `trend` has each month's counts, starting at the first records rather than with months of zeros. `span` has the totals from `fromMonth` to `month` (the whole trend when there's no `fromMonth`) and each kind's busiest month. Like `findTransparencyProjects`' budget totals, the arithmetic is done in code, and the `instruction` says never to add up, subtract or compare the numbers. The current month is labeled "(so far)". With that only in the `instruction`, replies said it some of the time.
- **High priority.** Like `getSubmissionOverview`, the `instruction` gives the high-priority complaint count, Urgent included, as reported speech filled in by code.
- **Statuses are current.** "ilan ang na-verify na businesses noong October?" got "2 businesses were verified in October" every time, though the report only knows that the 2 businesses submitted in October are Verified now. The `instruction` now starts with that kind of question and how to word the answer ("Of the 2 businesses submitted in October 2026, 2 are now Verified"). The model follows it about 2 times in 3 for businesses, but "ilang court reservations ang na-approve last month?" still gets "1 was approved". Questions about when something was reviewed ("how many complaints were resolved in October?") go to `findAuditLogs`, which has the dates.
- A summary called October the busiest month "for all categories" when new users peaked in July, until the `instruction` said each kind's busiest month can differ.
- Told not to work out percentages, the model did anyway ("100% were approved"), so that rule was dropped. Percentages and averages are the model's own arithmetic.
- "patingin ng analytics charts" got a written summary instead of a link to the page until the tool's description named that request. The link opens the page on the current month, since the page doesn't keep the picked month in the URL.

## Audit logs (admins)

Questions about what admins changed in the portal, like "sino ang nag-reject ng DR-12?", "ano ang mga binago ko kahapon?", "who changed the clearance fees?" or "ilang complaint ang na-resolve ngayong linggo?", go to `findAuditLogs` (`tools/admin/find-audit-logs.ts`). It searches the same entries as the Audit Logs page, with the page's filters (`getAuditLogsWhere` in `src/lib/audit.ts`). Its description says it's the only tool that knows who posted a news post or project, and that a submission's current status comes from the submission tools.

- **Who can see what.** Super admins search every admin's entries, like on the Audit Logs page, and `onlyMine` narrows them to their own. The other admins only get their own, like the Audit Logs tab on their profile, because that's all `getAuditLogs` lets them read. Passing `admin` as one of them returns an `error` telling the model to say only super admins can see other admins' changes. Without that, "ano ang ginawa ni Maria?" would get the user's own changes, given as Maria's.
- **Input.** `search` matches the entries' English summaries (reference numbers, titles, names, and statuses as "to Rejected"), and also the admin who did it, like the page's search box. `admin` matches only the admin who did it (their Clerk name or email), so "how many changes did Juan make?" doesn't also count entries that mention Juan. `category` and `action` are the page's Category and Action filters, with their labels in the descriptions. `dateFrom` and `dateTo` are Philippine days, as `"YYYY-MM-DD"`. Like `checkCourtAvailability`, the tool is built per request and its description has today's date and the past week (`Friday 2026-10-30 (today), Thursday 2026-10-29 (yesterday), …`), so the model looks up "kahapon" or "noong Lunes".
- **Output.** The 30 most recent matching entries (`MAX_ENTRIES`), each with when, who did it (with their role at the time), the category, the action, the summary, and the changed fields' values before and after, each cut to 200 characters. `total` is how many entries match in all, from a `count()` query, and for super admins `byAdmin` is how many each admin did, from a `GROUP BY`. The `instruction` gives the total as reported speech filled in by code, like `getSubmissionOverview`, and says to never count the entries. When more match than are listed, it tells the model to say the Audit Logs page (or the profile's tab) has them all.
- When a super admin wants to browse the entries, the `instruction` says to link the Audit Logs page. The other admins are told where their profile's tab is, since the profile's tabs aren't in the URL.
- The date filters used to read `"YYYY-MM-DD"` with `new Date(...)`, which takes it as UTC midnight. So the page's "From" day started at 8:00 AM Philippine time, and the end of "To" depended on the server's time zone. `getAuditLogsWhere` now uses the Philippine day's start and end (`+08:00`) on both the page and the assistant.

## News and announcements

Questions like "may brownout o water interruption ba ngayong linggo?", "kailan ang susunod na event?" or "any emergency announcements?" go to `findNews`.

- It takes no input and returns the 20 latest posts in the News & Announcements page's order (pinned first, then newest), each with its title, category, `pinned`, the date it was posted, the first 500 characters of its content and a `link`. Like `findBusinesses`, it leaves the matching to the model, so a post titled "Scheduled Power Interruption" still answers "may brownout ba?".
- The result has `today` (e.g. "Monday, October 26, 2026", in Philippine time) for "ngayong linggo" and "susunod". Its `instruction` says that `posted` is when the post went up, not when the event or interruption happens, so the model takes those dates from the content, or says the post doesn't give one. Content that was cut short ends with "…", and the `instruction` says only that content may have more in the full post. When it said every excerpt was cut short, the model told users to "see the full post" for details a short post didn't have.
- The `instruction` also says to go by each post's `category` for emergencies, events and announcements (the model once called the "Oplan Undas" Announcement an emergency), to leave out posts that don't fit (it listed unrelated posts after saying there were no emergency announcements), and to give the links of the posts the answer is about, up to 3.
- Dates inside a post's text can't be checked in code the way budgets are, so the model sometimes gets them wrong. Asked for this week's announcements, it included a post whose text gave a date that had already passed.
- A post's `link` (`View <title>`) goes to `/portal/news/<id>` rather than the public `/news/<id>` that share links use. Leaving `/portal` would unmount the portal layout, and with it the widget and the conversation. Signed-in users who open a share link are redirected to the portal's page too (`src/proxy.ts`).

## Transparency projects

Questions like "ano ang mga project ng barangay ngayon?", "magkano ang budget ng road project?" or "magkano lahat ng ginastos sa infrastructure?" go to `findTransparencyProjects`.

- It takes no input and returns every project (up to 50 listed, newest first) with its title, category, budget, a description cut to 200 characters, the address, the date it was posted and a `link` to `/portal/transparency/<id>`.
- Like `calculateCourtFee`, it does the arithmetic: `budgetTotals` has the total budget of all projects and of each category that has projects, added up in code over every project, including any past the 50 listed. Projects with no budget listed aren't counted, and `projectsWithNoBudget` says how many there are. The system prompt and the `instruction` tell the model never to add up budgets itself. For a group that isn't all projects or a whole category (e.g. two of the Infrastructure projects), it gives each one's budget without a total.
- The table has a budget, not what was actually spent, so the `instruction` tells the model to call the amounts budgets even when asked "magkano ang ginastos". Projects have no status either, so it's told not to call one ongoing or finished unless the description says so.

## Streaming and re-renders

Each streamed chunk updates `messages`, which re-renders `ChatPanel` and re-runs `messages.map` over **every** message, not only the one being streamed.

- `status` moves one way per request (`submitted` → `streaming` → `ready`). All server steps are part of one stream, so it doesn't drop back to `ready` between the tool call and the reply.
- A link becomes a button as soon as its markdown is complete. Until then Streamdown gives it the href `streamdown:incomplete-link`, which `AssistantLink` shows as plain text.
- The typing indicator (`isTyping`) shows while a response is in progress and the last part of the reply isn't text: before the first word, and while a tool runs between steps. It also shows while the browser answers a `getUserLocation` call or an action's card is loading, when `status` is already `ready`. A reply with no text yet isn't rendered, so the indicator takes its place.
- `MessageResponse` is memoized on its text, so its `components` (the `a` override) are read when the text changes, not on every render.

## Adding a form the assistant can open

1. Register it in `PORTAL_DIALOG_TARGETS` (`src/features/assistant/portal-dialogs.ts`) with a `label`, `page`, `description`, `audience` and `prefill`. Only "create" forms belong here; dialogs that act on an existing record (edit, delete, reject) need a specific row. Set `audience` to the role(s) whose view of the page renders the form. It decides which role's `getFormLink` lists the form, and the other role's names it as one they can't use (see [Targets the user's role can't use](#targets-the-users-role-cant-use)). The `encode-walk-in-*` forms have no `prefill`, since the admin has to choose the resident first. Put the text, choice and number fields the user could state in a sentence in `prefill`, not uploads, map locations or dates. A date works only where the model knows today's date, like the court reservation's (see [Prefilling the reservation date](#prefilling-the-reservation-date)).
2. In the component that owns the form, replace its `useState(false)` with `useDialogParam("<id>")`.
3. In the component that renders the form, pass `useDialogPrefill("<id>")` into its `defaultValues` (cast to `Partial<...FormValues>`).

`getFormLink`'s input schema, its description and the link all come from the registry, so there's nothing else to change.

## Adding a page the assistant can link to

Add it to `PORTAL_NAVIGATION_TARGETS` (`src/features/assistant/portal-navigation.ts`) with a `label`, `href` and `for`: what it's for in the view of each role that can open it. `getPortalPageLink` returns it only for roles allowed to open it, and the chat panel shows returned links as buttons.

## Adding a tool

1. Add a file to `src/features/assistant/tools/` exporting the tool, or a `buildXTool(context)` if it needs request context. Put it in `resident/` or `admin/` if only one role gets it; put a tool both roles use in `shared/`. Add a field to `AssistantToolContext` only if it needs trusted request context.
2. Write its description for the model: what it returns and the questions it answers, with examples across supported languages. The system prompt doesn't list the tools, so the description is where the model learns when to use it. If the tool is for a new kind of question, update the appropriate role prompt in `src/features/assistant/prompts/roles.ts`.
3. Give it an `execute` so the call finishes on the server, and return an `instruction` with anything the model needs to answer right. Do arithmetic, counting and date handling in code and give the model the result. If the result has records the user may want to open, give each a `link` made with `markdownLink` (`tools/shared/links.ts`), and say in the `instruction` when to include them.
4. Add role-specific tools to that role's registry; register shared tools in `tools/shared/index.ts`.

### Adding an action

1. Add its name to `PORTAL_ACTIONS` in `portal-actions/catalog.ts`, with its `audience` and the first part of the React Query keys to refetch.
2. Define it in `portal-actions/resident.ts` or `admin.ts` with `defineAction`. `prepare` must not change anything, since it also runs before the user confirms. It returns `{ error }`, or the card's `preview` and a `run` that calls the domain's existing server action. Check in `prepare` whatever would make `run` fail, so the user doesn't confirm something that can't be saved.
3. If a form does the same thing, add it to `portal-actions/form-actions.ts`.
4. Update the role's scope in `prompts/roles.ts`, and the user manual.

A tool only the browser can answer (like `getUserLocation`) has no `execute`. Answer it in the widget's `onToolCall` and resend the chat with `sendAutomaticallyWhen` (see [The user's location](#the-users-location)).

## Gotchas

- `getUserLocation`'s name must be the same string in `buildResidentTools`, `buildAdminTools`, the widget (`onToolCall`, `hasAnsweredToolCall`) and `getSharedUserLocation`. If it's not, the location request is never answered.
- Every tool the browser doesn't answer needs an `execute`. A call without a result stops the stream with no reply.
- Parallel tool calls are off (`providerOptions: { openai: { parallelToolCalls: false } }`), so the model makes one call per step. Once `findBusinesses` and `getUserLocation` were added, it sometimes added stray calls next to the one it needed, e.g. `calculateCourtFee` or `getUserLocation` next to the clearance form, in roughly one request in six. Tests showed the tools caused this, not the prompt. A flow that needs two tools (a lookup, then a form) takes two steps instead.
- The model and its settings are in `src/lib/openai.ts`, shared with the complaint features. `gpt-6-luna` is a reasoning model, so it takes a `reasoningEffort` instead of a `temperature`. The installed `@ai-sdk/openai` doesn't recognize it as one, so without `forceReasoning` the effort would be ignored. Its replies vary between runs, so check a prompt or tool change over several runs of the same question.
- `stopWhen` defaults to one step. Without `stepCountIs(...)`, the stream ends at the tool call and the reply has no text. Each tool call takes a step (parallel calls are off), and so does the reply. 8 covers a message asking for several forms and a lookup with room to spare. `maxDuration` is 60 seconds because each step is another model call.
- Put rules the model must follow in the system prompt or in a tool result's `instruction`, not only in a tool's description. When the form rules moved from the prompt into `getFormLink`'s description, `gpt-4o-mini` linked pages instead of forms, until the prompt's how-to and "do it now" rules named `getFormLink` again.
- **Why `gpt-6-luna` with low effort.** OpenAI shuts `gpt-4o-mini` down on January 14, 2027. In December 2026, 31 questions were asked 3 times each with the same prompt: `gpt-4o-mini` got 66 of 93 right, `gpt-6-luna` 85 with no reasoning and 89 with low effort. Low effort also took 3.8 seconds a reply, against 6.9 for `gpt-4o-mini`, and `gpt-6-luna` costs less per token. The changes for the misses (more excerpts, empty optional inputs and two prompt rules) brought it to 125 of 126 on 42 questions.
- The model often sends `""` for an optional input it doesn't need. Treat it like a missing one: check `if (endTime)`, not `endTime !== undefined`. The second made `checkCourtAvailability` refuse most reservations that came with a start time and a duration.
- Don't use `z.record()` in a tool's input schema. The AI SDK sends every object to OpenAI with `additionalProperties: false`, so a record reaches the model as "an object with no keys". That's why `prefill` is a list of `{ field, value }` pairs.
- Keep tool inputs lenient. If the model's arguments fail the input schema (e.g. a number where only a string is allowed), it retries in its next step, which can use up the last one and leave the reply with no text. That's why a prefill `value` accepts a string or a number, and the real checks happen in `parseDialogPrefill`.
- Authorization belongs on the server. The route picks the tools from the session's role, so an admin-only tool goes only in `buildAdminTools`. When a role can't use a page or form, name it in the prompt or the description with what to tell the user, or the model substitutes the closest one (see [Targets the user's role can't use](#targets-the-users-role-cant-use)). A link is only a UI convenience; the page's server actions still check permissions.
- `useDialogParam` uses `useSearchParams`, which needs a Suspense boundary on statically prerendered pages. `src/app/portal/layout.tsx` wraps the page content in `<Suspense>` for this. A form hosted outside `/portal` needs its own boundary unless that page is dynamic.
- Shared portal components may import the feature's navigation, dialog and knowledge-base configuration modules. The server retrieval and tools remain behind the assistant server flow; the feature entry point exposes only the shared configuration, context, prompt and tool builders.
