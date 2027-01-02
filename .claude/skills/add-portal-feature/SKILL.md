---
name: add-portal-feature
description: Checklists of every file to touch when adding or extending something in this portal. Use when adding a portal page, a create form or dialog, a server action, a submission type (like document requests or complaints), a status, a file upload field, a user data table or an admin action, and when reviewing such a change for missed steps.
---

# Add a portal feature

`CLAUDE.md` explains the conventions. This lists the places that are easy to miss. Most of them fail silently: nothing breaks, but a link, notification, log entry or data deletion is missing.

Pick the sections that apply, copy their items into a task list, then finish with **Always**. For a full example, follow the complaint feature (`src/actions/complaints.ts` and `src/components/complaint/`).

## A portal page

- [ ] `src/app/portal/<page>/page.tsx`, using `PageHeader` and choosing the admin or resident component with `isAdminRole`.
- [ ] `src/proxy.ts`: add it to `isAdminRoute`, `isSuperAdminRoute` or `isResidentOnlyRoute` if only some roles can open it. If it also has a public version, add that to `isPublicOnlyRoute`.
- [ ] `src/components/portal-sidebar.tsx`: add it to `menuGroups`, with the matching `audience`.
- [ ] `src/features/assistant/portal-navigation.ts`: add a target, leaving out of `for` the roles that can't open it.

## A create form or dialog

- [ ] Zod schema in `src/schemas/<domain>-schema.ts`, with option lists exported as constants.
- [ ] Form in `src/components/<domain>/forms/`, dialog in `dialogs/`.
- [ ] `src/features/assistant/portal-dialogs.ts`: add the dialog with its `audience` and `prefill` fields. Only create forms belong here, not ones that act on an existing record.
- [ ] Open it with `useDialogParam("<id>")`, and spread `useDialogPrefill("<id>")` into the form's default values.

## A server action

- [ ] Start with `requireAdmin`, `requireSuperAdmin`, `requireSubmitter` or `getAuthRole`. The page's role check only hides the UI.
- [ ] For a resident's own record, check that they own it and that its status still allows the change.
- [ ] Validate the input on the server with the form's Zod schema. The form's validation can be bypassed.
- [ ] Mask swear words in free text with `censorFields` (`src/lib/profanity.ts`) before it's saved or logged. Leave out people's names, addresses and links.
- [ ] Leave out fields the viewer shouldn't see, rather than hiding them in the component.
- [ ] In the component, invalidate the domain's whole query prefix, e.g. `["complaints"]`.

## An admin action

- [ ] Call `logAudit` after the change is saved, with the reference number in the summary. If residents can call the action too, log only when `isAdmin`.
- [ ] Add any new action or entity type to `src/lib/pages/audit-logs.ts`, including a link in `getAuditLogHref`.
- [ ] When it changes a resident's submission, call `notifyStatusChange` or `notifyDeletion`.

## A status

- [ ] Add it to the domain's `*_STATUSES` in `src/schemas/`. Document request statuses are listed in `src/db/schema.ts` instead.
- [ ] Badge color and labels in `src/lib/pages/<domain>.ts`.
- [ ] Search `src` for an existing status of that domain. These name statuses directly: the domain's actions, its actions menu and view dialog, `src/actions/home.ts`, the Set Status tab (`set-<domain>-status.tsx` and `use-set-<domain>-status.ts`), `src/components/home/needs-attention-queue.tsx`, `src/components/complaint/complaints-map-view.tsx` and `src/features/assistant/tools/admin/get-submission-overview.ts`. Analytics breakdowns read the enum, so they update themselves.
- [ ] Decide who can still edit or delete a submission in that status, and check it in the action.

## A file upload field

- [ ] Add its location to `PUBLIC_UPLOAD_PREFIXES` or `PRIVATE_UPLOAD_PREFIXES` in `src/lib/storage.ts`. Anything personal is private.
- [ ] Store it as a JSON column of `Omit<MediaItem, "file">[]`.
- [ ] Check new files in the action with `assertOwnUploads`, and if residents upload them, add the column to `RESIDENT_FILES` (both in `src/lib/submission-files.ts`).
- [ ] Save or delete the record first, then remove its old files with `deleteRemovedFiles` or `deleteFile`.
- [ ] Add the column to `deleteAllUserData` (see below).

## A table holding user data

- [ ] `deleteAllUserData` in `src/actions/user-management.ts`: delete the user's rows, and collect their file keys first if it has uploads. If this is missed, "Delete All User Data" leaves personal data behind.
- [ ] Get names and emails with `getUserDisplayInfoMap`, not from stored copies.

## A submission type

Everything above, plus:

- [ ] `createReferenceNumbers("<PREFIX>")` in `src/lib/pages/<domain>.ts`.
- [ ] `notificationTypeEnum` in `src/db/schema.ts`, and `NOTIFICATION_TYPE_CONFIG` in `src/lib/pages/notifications.ts`.
- [ ] Walk-ins: an `encode<Type>` action using `resolveWalkInAuthor`, the `encodedBy` column, its statuses in `WALK_IN_STATUSES`, and an `EncodeWalkInDialog` on the admin page (see **Walk-in residents** in `CLAUDE.md`).
- [ ] `useViewParam` on the page, so `?view=<id>` links open the record.
- [ ] Home page: `src/actions/home.ts` and `src/components/home/`.
- [ ] Profile: a tab in `src/components/profile/profile-tabs.tsx`.
- [ ] Analytics: `src/actions/analytics.ts` and `src/components/analytics/analytics-dashboard.tsx`.
- [ ] Assistant tools: `shared/submissions.ts`, `resident/get-my-submissions.ts`, `admin/get-handled-submissions.ts`, `admin/get-submission-overview.ts` and `admin/get-analytics.ts` in `src/features/assistant/tools/`, plus the scope in `prompts/roles.ts`. To let the assistant find it by reference number and change its status, add it to `portal-actions/submissions.ts`, `portal-actions/admin.ts`, `portal-actions/resident.ts` and `admin/find-submissions.ts` too.

## Always

- [ ] **Database:** if `src/db/schema.ts` changed, tell the user what to push and that queries on the changed table fail until they do. Don't run `drizzle-kit push` yourself unless they agree.
- [ ] **Checks:** run `npx tsc --noEmit` and `npx eslint <changed files>`.
- [ ] **Look at it:** use the `check-ui` skill at phone and desktop widths, in dark mode too.
- [ ] **Docs:** update the matching file in `docs/walkthroughs/`, and `docs/ai-assistant.md` if the assistant changed.
- [ ] **Manual:** tell the user if the change makes the user manual wrong, and offer the `update-user-manual` skill.
