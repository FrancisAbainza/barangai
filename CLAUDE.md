# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev              # Dev server on http://localhost:3000
npm run build            # Production build, including the type check
npm run lint             # ESLint (single file: npx eslint src/path/file.tsx)
npx tsc --noEmit         # Type check only
npx drizzle-kit push     # Sync src/db/schema.ts to the Neon database
npx drizzle-kit studio   # Database GUI
npm run backfill:user-snapshots   # One-time: copy existing Clerk users into user_snapshots
```

- There is no test suite.
- `tsc` also checks the generated `.next/dev/types`, so errors there about missing `page.js` files come from deleted routes, not from the source.
- `postinstall` patches `next-themes` in `node_modules` (`scripts/patch-next-themes.mjs`) and fails if an upgrade changes the code it patches.

### Database changes

- Tables are synced with `push`. Never run `drizzle-kit generate`: `drizzle/` holds only the pgvector migration, so it would write a migration that recreates every table.
- The owner applies changes to the live database. Don't run `push` without asking.
- `select()` names every schema column, so a column added to the schema breaks queries on that table until it exists in the database.

## Architecture

Next.js 16 App Router app for a Philippine barangay: a public site plus a `/portal` for residents and staff. Stack: Clerk (auth), Neon Postgres with Drizzle, React Query, Cloudflare R2, Google Maps, and the Vercel AI SDK with OpenAI. `@/*` maps to `src/*`.

### Auth and roles

- `src/proxy.ts` is the Clerk middleware (Next 16's name for middleware). It holds the matchers for protected, admin-only, super-admin-only and resident-only routes, and redirects signed-in users from public pages to their `/portal` counterparts. A new restricted page needs an entry there.
- Public pages are in the `src/app/(public)` route group, whose layout has the public header. Don't put anything that depends on being signed in in the root layout: it isn't rendered again on client-side navigation, so it would stay on screen after signing in or out.
- The role is in Clerk `publicMetadata.role`, exposed to the server as `sessionClaims.metadata.role`. Only `admin` and `superadmin` are stored; no role means resident. Use the helpers in `src/lib/roles.ts` (client-safe), since `isAdminRole` includes super admins.
- Server actions enforce authorization themselves with `src/lib/auth.ts`: `getAuthRole`, `requireAdmin`, `requireSuperAdmin`, `requireSubmitter` for submitting requests, and `requireVerified` for commenting and reacting. They also check submissions with the form's Zod schema, since an action can be called without the form.
- Most feature pages pick `admin-<domain>.tsx` or `resident-<domain>.tsx` by role. That only decides the UI, so actions must also withhold data the viewer shouldn't see (e.g. `fetchComplaintsPage` blanks the complainant on followed complaints).

### Resident verification (RBIM)

Residents can't enter `/portal` until their profile is `Verified`; `src/app/portal/layout.tsx` redirects them to `/verification`, and `PortalAccessGuard` repeats the check on each page change, since the layout isn't rendered again then. Verification matches their Clerk primary email plus first and last name against `rbim_records`, the registry an admin uploads as a spreadsheet in Barangay Settings (`src/lib/rbim-identity.ts`). The matched record is copied into the profile, so both tables spread the same `rbimFormColumns` in the schema, which follow the paper RBIM form (plus an email and mobile number, which the form doesn't have). A new column also needs its header in `src/lib/excel/rbim.ts`; `docs/rbim_records_template.xlsx` is an empty workbook with the headers.

A profile's status is recomputed in several places, so keep them consistent: `saveResidentProfile`, `saveRBIMRecords` (replaces all records, then rechecks every profile) and the Clerk webhook on `user.updated`. `requireSubmitter` also rechecks the match on each submission. Admins skip all of this.

### Data flow

Client components call server actions in `src/actions/<domain>.ts` through React Query. API routes exist only for R2, the chat, the Clerk webhook and the cron jobs.

- **Query keys** start with the domain (`["complaints", "admin", "queue"]`), and mutations invalidate the whole prefix (`["complaints"]`). `revalidatePath` is used only for server-rendered settings.
- **Per domain:** `src/components/<domain>/` (`dialogs/`, `forms/`, tables), a Zod schema in `src/schemas/`, and labels, badge variants and reference numbers in `src/lib/pages/<domain>.ts`. Enum values live in the schema files and feed the `pgEnum`s in `src/db/schema.ts`.
- **Profanity:** actions mask swear words in typed text with `censorFields` or `censorProfanity` (`src/lib/profanity.ts`, which has the word list) before saving or logging it, so a new free-text field needs it too. Don't mask people's names, which have to match the RBIM. Complaint triage gets the original text.
- **User names and emails** live in Clerk, not in the tables. Actions join them in memory with `getUserDisplayInfoMap` (`src/lib/clerk-users.ts`), which falls back to `user_snapshots` for deleted users. It fetches at most 100 users per call.
- **No interactive transactions:** the database client is `neon-http`. Use `db.batch` for writes that must succeed together, with `requireInBatch` (`src/lib/batch-guard.ts`) to undo it all if a condition is false, as in `writeIfTimeIsFree` for court reservations.
- **`"use server"` files:** don't re-export types with `export type { X }`; it causes a runtime ReferenceError. Declaring types there is fine.
- **Dates:** filters and calendar days are Philippine time, so build boundaries with an explicit `+08:00` offset rather than relying on the server's time zone.
- `barangay_settings` and `rbim_registry` are singleton rows with `id = 1`.

### Side effects of a status change or deletion

Actions that change or delete a submission also have to:

1. Notify the resident with `notifyStatusChange` or `notifyDeletion` (`src/lib/notify.ts`), which also sends Web Push notifications. These skip admins and the person making the change.
2. Record admin actions with `logAudit` (`src/lib/audit.ts`) after the change is saved. If residents can call the action too, log only when `isAdmin`. New actions or entity types go in `src/lib/pages/audit-logs.ts` and need no database change.

`setComplaintStatus` and `deleteComplaint` in `src/actions/complaints.ts` show the full pattern. Separately, two daily Vercel crons (`vercel.json`) mark submissions `Expired`: pickup document requests after 7 days in `Ready for Pickup`, and court reservations still `Pending` when their date passes. Both need `CRON_SECRET` (`src/lib/cron.ts`). The Hobby plan runs a cron at most once a day, at any time within its hour (UTC), and can skip or repeat a run, so they have to be safe to run late or twice.

An `Expired` reservation that was paid stays in the review queue until an admin sends the money outside the portal and sets it to `Refunded` with the receipt. Only the cron sets `Expired`, but admins can refund any paid reservation. `canChangeStatus` (`src/lib/pages/court-reservations.ts`) has the status changes allowed for reservations.

### GCash payments

Residents pay the barangay's GCash number, from GCash or another e-wallet or bank, then upload the receipt. The AI reads it on the form, and again on submit, when `checkReceipt` (`src/lib/receipt-check.ts`) refuses it if it isn't a receipt, can't be read, was already used, is for less than the amount due, or doesn't show the barangay's GCash number or account name as the recipient (`getReceiptError` in `src/lib/payment-receipt.ts`, shared with the forms). Receipts hide part of the recipient's number and name, so the visible characters are matched against the GCash number and account name in Barangay Settings. Less certain problems, and overpayments, are saved in `receiptIssues` for admins, and the actions blank that column for residents. An edit that keeps the receipt and the amount due isn't checked again. An admin who sends back the excess of an overpayment says so in the message and attachments of Approved or Ready for Pickup, since `Refunded` cancels a court reservation.

The receipt's reference number is saved as `paymentReferenceNumber` (not the `DR-12` kind). `src/lib/payment-reference-check.ts` finds one already used for a document request or court reservation, except a rejected one, since those residents submit again with the same payment. Any other paid submission needs its table added there, its own partial unique index, and `useReceiptReading` in its form.

### Walk-in residents

Admins can encode each type of submission for someone who came to the barangay hall, chosen from the RBIM (`src/components/walk-in/`, and the `encode*` actions beside the `create*` ones). `resolveWalkInAuthor` (`src/lib/walk-ins.ts`) gives the submission's `requesterId`, `complainantId` or `ownerId`: the person's verified account, or else a `walkin_…` ID from `walk_in_residents`, a copy of their RBIM record. So an author isn't always a Clerk user: check with `isWalkInId` before sending the ID to Clerk, notifying them or linking to their profile. `encodedBy` is what marks a walk-in, even one linked to an account, and residents can't edit or delete an encoded submission, except a business. Cash payments save `officialReceiptNumber` and `cashAmount` instead of a GCash receipt, so use `isPaid` (`src/lib/pages/court-reservations.ts`) to tell if a reservation was paid. The admin picks the status to encode with (`WALK_IN_STATUSES` in `src/schemas/walk-in-schema.ts`), in case it was already handled, so the actions also set what that status needs, such as `handlerId` and `claimedAt`. Someone who registers later isn't linked to their earlier walk-ins.

### Ayuda distribution

Admins build a program's masterlist from the RBIM, publish it, and record who claimed (`src/actions/ayuda.ts`, with the matching rules in `src/lib/pages/ayuda.ts`). Residents don't apply, and no one outside the RBIM can be added. A program is given to each person, household or family (`givenTo`), and `groupPeople` splits the RBIM by its household or family number (a family number is unique in the barangay, and a family can span households): each row is one stub, listed under the head with the rest in `members`. That choice can't change until a draft's masterlist is cleared. Beneficiaries are copies of RBIM records, since each upload replaces those, and have no `userId`: `getAyudaIdentityKey` (`src/lib/ayuda.ts`) finds their account by email and name. For the same reason, `deleteAllUserData` leaves masterlists alone. Stub numbers are never reused, and `releaseAyuda` checks everything in its `UPDATE` so a stub can't be claimed twice. The printouts are in `/ayuda-print`, outside the portal layout, whose fixed height would cut them off.

### File storage

The browser uploads straight to R2 with presigned URLs from `/api/r2`, using the helpers in `src/lib/storage.ts`. Every upload location must be listed there in `PUBLIC_UPLOAD_PREFIXES` (anyone can view, only admins can upload) or `PRIVATE_UPLOAD_PREFIXES`, or the upload is rejected. Files are stored in JSON columns as `Omit<MediaItem, "file">[]`. Any signed-in user with the key can read a private file, except those under `ADMIN_ONLY_PREFIXES` in the `/api/r2` route: `rbim-registry/` (and its old name `rbi-registry/`) and `ayuda/authorizations/`.

An action that saves files from the browser has to check them with `assertOwnUploads` (`src/lib/submission-files.ts`), or a submission could point to someone else's file and have it deleted. Residents can't delete a file that a record still uses, so save or delete the record first, then its files. A new upload field for residents needs its column in `RESIDENT_FILES` there.

### Dialogs in the URL

`?view=<id>` (`useViewParam`) opens a record's details and `?dialog=<id>` (`useDialogParam`) opens a create form, optionally filled in with `?prefill=`. Notifications, the admin home page and the AI assistant link to these, so keep them working when changing a page. The hooks need a Suspense boundary, which the portal layout provides.

### AI assistant

The assistant lives in `src/features/assistant/`, and `/api/chat` only checks auth and delegates to its `server.ts`. Tools are grouped by who can use them (`resident/`, `admin/`, `shared/`). Pages and forms it can link to are registered in `portal-navigation.ts` and `portal-dialogs.ts`, so a new portal page or create form should be added there. What it can change for the user is in `portal-actions/`: these tools have no `execute`, and only the user's tap on a card runs them, through the domain's own server action. Keep it that way, and don't let a tool's `execute` change data. Each message is cleaned (`context/message-sanitizing.ts`) and screened (`context/message-screening.ts`) before the model gets it. Read `src/features/assistant/README.md` and `docs/ai-assistant.md` before changing it.

The text model and its settings are in `src/lib/openai.ts`, which the assistant and the complaint features share. Other OpenAI calls: complaint triage and response planning (`src/actions/complaints.ts`), the valid ID check (`src/lib/valid-id-check.ts`), the payment receipt check (`src/lib/receipt-check.ts`) and knowledge base embedding (`src/actions/knowledge-base.ts`).

## Documentation

- `README.md` covers setup of each external service, the environment variables and deployment. Update it when any of these change.
- `docs/ai-features.md` lists every OpenAI call, and `docs/ai-assistant-prompts.md` has sample messages for testing the assistant.
- `docs/walkthroughs/` traces the main flows (document requests, complaints, court reservations, businesses, ayuda distribution, push notifications, the assistant) in the order the code runs.

## Skills

Skills are in `.claude/skills/`. Three are specific to this project:

- `add-portal-feature`: checklists of the files to touch when adding a page, form, action, status or submission type.
- `check-ui`: how to screenshot and test pages in headless Chrome.
- `update-user-manual`: the sources of the short illustrated user manual and the detailed one for the AI Assistant (the knowledge base), and how to rebuild the PDFs.

The others are published skills tracked in `skills-lock.json`; update them with `npx skills update -p`, not by hand. Where one disagrees with this file, follow this file. For example, keep `createRouteMatcher` in `src/proxy.ts`, call OpenAI through `@ai-sdk/openai` rather than the AI Gateway, and don't switch the shadcn preset.
