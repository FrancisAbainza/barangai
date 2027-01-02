# Community Hub businesses, line by line

This traces the code behind Community Hub businesses in the order it runs, jumping between files when the code does. It covers a resident submitting their business, an admin verifying it so everyone can see it, and the owner editing it later, which sends it back for review.

Line numbers are as of December 29, 2026. If they've shifted, search for the quoted code.

## Submitting a business

The resident is verified. On `/portal/community-hub`, they tap **Add Business** and fill in "Aling Nena's Karinderya": a description, the Food & Beverage category, a contact number, the days and hours they're open, two photos, their business permit and a pin on the map. Then they submit.

If they choose **Others**, the form asks for a custom category ([business-form.tsx:102-114](../../src/components/community-hub/forms/business-form.tsx#L102-L114)). The custom label is shown on the business, while its stored category remains **Others** for filtering.

### In the browser

**1.** [create-business-dialog.tsx:19](../../src/components/community-hub/dialogs/create-business-dialog.tsx#L19)

```tsx
const [open, setOpen] = useDialogParam("submit-business");
```

The dialog is on the Community Hub page for residents only, since admins use **Encode Walk-in** ([page.tsx:23](../../src/app/portal/community-hub/page.tsx#L23)). Its open state lives in the URL as `?dialog=submit-business`, like the other services' forms, so the AI assistant can link to it.

**2.** [create-business-dialog.tsx:25-29](../../src/components/community-hub/dialogs/create-business-dialog.tsx#L25-L29) and [line 67](../../src/components/community-hub/dialogs/create-business-dialog.tsx#L67)

```tsx
const { data: residentProfile, isLoading: isResidentProfileLoading } = useQuery({
  queryKey: ["resident-profile", user?.id],
  queryFn: () => getResidentProfile(user!.id),
  enabled: !!user?.id,
});
// …
const canSubmit = !isResidentProfileLoading && !!residentProfile;
```

Residents need a saved profile (Resident Credentials) to submit. Everyone who can enter the portal has one, so this only matters while it's loading. Without one, the **Add Business** button is disabled (line 73) with a link to fill them in (lines 78-85), and line 70 keeps the dialog shut even on a `?dialog=` link. `createBusiness` doesn't check this (step 8).

**3.** [create-business-dialog.tsx:72-77](../../src/components/community-hub/dialogs/create-business-dialog.tsx#L72-L77)

```tsx
<DialogTrigger asChild>
  <Button size="lg" className="gap-2" disabled={!canSubmit}>
    <Store className="size-4" />
    Add Business
  </Button>
</DialogTrigger>
```

Tapping it calls the dialog's `onOpenChange`, which is `setOpen` (line 70), so `?dialog=submit-business` is added and the dialog opens.

**4.** [business-form.tsx:47-50](../../src/components/community-hub/forms/business-form.tsx#L47-L50)

```tsx
} = useForm<BusinessFormValues>({
  resolver: zodResolver(businessFormSchema),
  defaultValues: { ...baseDefaults, ...defaultValues },
});
```

The form starts empty with Food & Beverage picked (`baseDefaults`, lines 28-39), unless the AI assistant's link filled some fields in (`useDialogPrefill`, [create-business-dialog.tsx:20](../../src/components/community-hub/dialogs/create-business-dialog.tsx#L20)).

**5.** The resident fills it in:

- Operating hours are three fields, `operatingHours.days`, `.opens` and `.closes` ([business-form.tsx:150](../../src/components/community-hub/forms/business-form.tsx#L150), [184](../../src/components/community-hub/forms/business-form.tsx#L184) and [201](../../src/components/community-hub/forms/business-form.tsx#L201)), saved together as `{ days, opens, closes }`.
- Photos take up to 10 images ([business-form.tsx:222](../../src/components/community-hub/forms/business-form.tsx#L222)), and the permit exactly 1 document ([business-form.tsx:242](../../src/components/community-hub/forms/business-form.tsx#L242)). Both stay in the browser until submit, like a document request's receipt ([Document requests](document-requests.md), step 6).
- The location is the same `MapPicker` as a complaint's ([business-form.tsx:265](../../src/components/community-hub/forms/business-form.tsx#L265); see [Complaints](complaints.md), steps 3-4), but optional. A business without one isn't on the map.

**6.** [business-form.tsx:54](../../src/components/community-hub/forms/business-form.tsx#L54)

```tsx
<form onSubmit={handleSubmit(onSubmit)}>
```

**Submit** checks the values against `businessFormSchema` ([business-schema.ts:30-59](../../src/schemas/business-schema.ts#L30-L59)): a name of at least 3 characters, a description of at least 10, a contact number of 10 to 12 digits with an optional `+`, a valid link or none, at least one day with opening and closing times (lines 22-26), at most 10 photos, exactly one permit, and a custom category if the category is Others. Then it calls the dialog's `submitBusiness`.

**7.** [create-business-dialog.tsx:35-55](../../src/components/community-hub/dialogs/create-business-dialog.tsx#L35-L55)

```tsx
const uploadedPhotos = await Promise.all(
  (data.photos ?? []).map(async (item) => {
    if (!item.file) return item;
    const key = await uploadFile(item.file, "community-hub/photos");
    return { ...item, key, file: undefined };
  })
);

const uploadedPermit = await Promise.all(
  data.permit.map(async (item) => {
    if (!item.file) return item;
    const key = await uploadFile(item.file, "community-hub/permits");
    return { ...item, key, file: undefined };
  })
);

await createBusiness({
  ...data,
  photos: uploadedPhotos,
  permit: uploadedPermit,
});
```

Uploads the photos under `community-hub/photos` and the permit under `community-hub/permits` (how `uploadFile` works is in [Document requests](document-requests.md), step 8), then calls the server action with their keys.

### On the server

**8.** [business.ts:28-33](../../src/actions/business.ts#L28-L33)

```ts
const { userId, isAdmin } = await requireSubmitter();
const { photos = [], permit, ...data } = businessFormSchema.parse(
  censorFields(input, ["name", "description", "customCategory"])
);
assertOwnUploads(photos, "community-hub/photos", userId);
assertOwnUploads(permit, "community-hub/permits", userId);
```

Stops a signed-out caller, or a resident whose name and email no longer match the RBIM, then checks the details again with the form's schema, since anyone can call a server action without the form. `censorFields` ([profanity.ts](../../src/lib/profanity.ts)) replaces swear words with asterisks after their first letter. `assertOwnUploads` ([submission-files.ts](../../src/lib/submission-files.ts)) refuses a file key that isn't the user's own upload, because deleting the business also deletes its files.

**9.** [business.ts:35-49](../../src/actions/business.ts#L35-L49)

```ts
await db.insert(businessesTable).values({
  name: data.name,
  // …description, category, customCategory, contactNumber
  socialMediaLink: data.socialMediaLink || null,
  operatingHours: data.operatingHours,
  photos: data.photos,
  permit: data.permit,
  location: data.location || null,
  ownerId: userId,
});
```

Saves the business, with the session's user as its owner. It starts as Pending. Admins are refused, since they use `encodeBusiness`. Submitting sends no notification and isn't audit logged.

### Back in the browser

**10.** [create-business-dialog.tsx:57-61](../../src/components/community-hub/dialogs/create-business-dialog.tsx#L57-L61)

```tsx
onSuccess: () => {
  queryClient.invalidateQueries({ queryKey: ["businesses"] });
  toast.success("Business submitted successfully.");
  setOpen(false);
},
```

Every `["businesses"]` query fetches again, and the dialog closes. If anything in steps 7-9 threw, lines 62-64 show "Failed to submit business. Please try again." and the form keeps what the resident entered.

**11.** [resident-community-hub.tsx:69-72](../../src/components/community-hub/resident-community-hub.tsx#L69-L72)

```tsx
const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
  queryKey: ["businesses", "verified", { search: debouncedSearch, category, ownedByMe }],
  queryFn: ({ pageParam }) =>
    getVerifiedBusinesses({
```

The resident's list is one of those queries. On the server, `getVerifiedBusinesses`:

- [business.ts:251](../../src/actions/business.ts#L251) `const conditions = [ownedByMe ? isOwn : or(isOwn, eq(businessesTable.status, "Verified"))];` lists Verified businesses plus the caller's own in any status, so other residents never see a Pending one.
- [business.ts:268](../../src/actions/business.ts#L268) `return fetchBusinessesPage(conditions, offset, desc, isOwn);` passes `isOwn` as `pinFirst`, which [lines 75-79](../../src/actions/business.ts#L75-L79) sort ahead of the rest.

"Aling Nena's Karinderya" is first in the grid, with a badge saying it isn't verified yet. `fetchBusinessesPage` returns each business's whole row and its owner's name and email (lines 94-99). For other people's Verified businesses, `hideOwnerDetails` ([business.ts:108-118](../../src/actions/business.ts#L108-L118)) then blanks the permit, the owner's email, the handler and any rejection before residents get them.

## Verifying it

An admin opens `/portal/community-hub` and clicks **Review next** in the banner until this business opens. They check the permit in **Business Info**, then set it to **Verified** in the **Set Status** tab.

### In the browser

**12.** [admin-community-hub.tsx:111-116](../../src/components/community-hub/admin-community-hub.tsx#L111-L116)

```tsx
const { queue, bannerProps, dialogProps } = useReviewQueue({
  domain: "businesses",
  loadQueue: getBusinessQueue,
  viewId,
  setViewId,
});
```

Runs the banner, the dialog it opens and the prompt for the next business. All four admin pages share this hook, and [Document requests](document-requests.md#marking-it-processing), steps 13-14, follows it line by line. `getBusinessQueue` ([business.ts:272-294](../../src/actions/business.ts#L272-L294)) gets every Pending business and the Processing ones that this admin is handling, oldest first. It also gets the ones left without a handler, because their admin was demoted, banned or deleted ([release-submissions.ts:9](../../src/lib/release-submissions.ts#L9)).

**13.** [set-business-status.tsx:22-29](../../src/components/community-hub/set-business-status.tsx#L22-L29)

```tsx
<StatusConfirmation
  description="Lists the business in the Community Hub, where every resident can see it. Check the business permit in Business Info first."
  submitLabel="Verify Business"
  icon={BadgeCheck}
  onSubmit={() => saveStatus({ status: "Verified" })}
  isSaving={isSaving}
  secondaryButton={skipButton}
/>
```

Admins get the **Set Status** tab while the business is Pending or Processing (`canSetStatus`, [view-submission-dialog.tsx:81](../../src/components/community-hub/dialogs/view-submission-dialog.tsx#L81)). Verified needs no details, so it only shows this button. `saveStatus` comes from `useSetBusinessStatus` ([use-set-business-status.ts:8-23](../../src/hooks/use-set-business-status.ts#L8-L23)), which calls the server action through the shared `useSaveStatus` ([use-save-status.ts:41-56](../../src/hooks/use-save-status.ts#L41-L56)), with the `updatedAt` of the business that the admin is looking at.

### On the server

**14.** [business.ts:310-317](../../src/actions/business.ts#L310-L317)

```ts
const handlerId = await requireAdmin();

const [existing] = await db.select().from(businessesTable).where(eq(businessesTable.id, id));
if (!existing) return { error: "This business was deleted, so its status can't be changed." };
const changedError = getChangedSinceSeenError("business", existing, seenUpdatedAt);
if (changedError) return { error: changedError };
if (existing.status === status) return;
```

Throws unless the caller is an admin, and loads the business as it is before the change. If the owner edited it or another admin handled it while the dialog was open, `updatedAt` is different, so nothing is saved and the admin is told which of the two happened ([review-queue.ts:44-53](../../src/lib/review-queue.ts#L44-L53)).

**15.** [business.ts:319-333](../../src/actions/business.ts#L319-L333)

```ts
const [updated] = await db
  .update(businessesTable)
  .set({
    status,
    handlerId: status === "Pending" ? null : handlerId,
    ...(status === "Rejected"
      ? // …the reason and attachments
      : { rejectionReason: null, rejectionAttachments: [] }),
    updatedAt: new Date(),
  })
  .where(and(eq(businessesTable.id, id), eq(businessesTable.status, existing.status)))
  .returning({ id: businessesTable.id });
if (!updated) return { error: CHANGED_WHILE_SAVING_ERROR };
```

Saves Verified with the admin as its handler, and clears any rejection. If another admin changed the status since step 14, it matches no row, so nothing is saved.

**16.** [business.ts:335-343](../../src/actions/business.ts#L335-L343)

```ts
await notifyStatusChange({
  userId: existing.ownerId,
  actorId: handlerId,
  type: "community-hub",
  referenceId: id,
  subject: `business "${existing.name}"`,
  previousStatus: existing.status,
  status,
});
```

Notifies the owner: `Your business "Aling Nena's Karinderya" is now Verified.`, linking to `/portal/community-hub?view=<id>`, its Submission Info. From here it's the same code as a complaint's status change, line by line in [Phone notifications](phone-notifications.md#sending-a-status-change) (steps 6-20).

**17.** [business.ts:345-351](../../src/actions/business.ts#L345-L351)

```ts
await logAudit({
  action: "status-changed",
  entityType: "business",
  entityId: id,
  summary: `Changed ${formatReferenceNumber(id)} "${existing.name}" from ${existing.status} to ${status}`,
  changes: details ? [{ label: "Message", from: null, to: details.reason }] : [],
});
```

Records "Changed CH-5 "Aling Nena's Karinderya" from Pending to Verified" on the Audit Logs page ([audit.ts:112-137](../../src/lib/audit.ts#L112-L137)).

### Back in the browser

**18.** [use-save-status.ts:57-66](../../src/hooks/use-save-status.ts#L57-L66)

```ts
onSuccess: (_data, { status }) => {
  toast.success(successMessage(status));
},
// …
onSettled: () => {
  for (const key of queryKeys) queryClient.invalidateQueries({ queryKey: [key] });
},
```

The toast says "Business marked as Verified." and the dialog closes. Since the business was opened from the banner, `NextSubmissionDialog` asks whether to go on with the next one.

The admin's lists fetch again. From now on the business is Verified, so step 11's condition includes it for every resident, the map pins it at its location, and the AI assistant's `findBusinesses` lists it, since it loads every Verified business.

## Editing it

A month later, the owner changes their hours. They pick **Edit** from their business's actions menu, which only the owner gets ([business-actions-menu.tsx:82-87](../../src/components/community-hub/business-actions-menu.tsx#L82-L87)).

### In the browser

**19.** [edit-business-dialog.tsx:39](../../src/components/community-hub/dialogs/edit-business-dialog.tsx#L39)

```tsx
const needsConfirmation = !isAdmin && business.status === "Verified";
```

A resident's edit sends the business back for review, so for a Verified one they confirm first. The form opens with the business's current values (lines 83-94).

**20.** [edit-business-dialog.tsx:95-98](../../src/components/community-hub/dialogs/edit-business-dialog.tsx#L95-L98)

```tsx
onSubmit={async (data) => {
  if (needsConfirmation) setConfirmingData(data);
  else await submitBusiness(data);
}}
```

The owner saves. The business is Verified, so the values are held in `confirmingData`, which opens "Submit your business for review again?" (lines 103-111), saying other residents won't see it until it's verified again. **Save Changes** calls `saveBusiness(confirmingData!)` (line 119).

**21.** [edit-business-dialog.tsx:48-55](../../src/components/community-hub/dialogs/edit-business-dialog.tsx#L48-L55)

```tsx
const uploadedPhotos = await uploadAddedFiles(data.photos ?? [], "community-hub/photos");
const uploadedPermit = await uploadAddedFiles(data.permit, "community-hub/permits");

await updateBusiness(business.id, {
  ...data,
  photos: uploadedPhotos,
  permit: uploadedPermit,
});
```

The photos and permit that were already saved have no `file`, so they keep their keys. Only new ones are uploaded.

### On the server

**22.** [business.ts:377-383](../../src/actions/business.ts#L377-L383)

```ts
await requireSubmitter();
const { business, userId, isAdmin } = await requireBusinessOwnerOrAdmin(id);
const { photos = [], permit, ...data } = businessFormSchema.parse(
  censorFields(input, ["name", "description", "customCategory"])
);
assertOwnUploads(photos, "community-hub/photos", userId, business.photos);
assertOwnUploads(permit, "community-hub/permits", userId, business.permit);
```

Runs `requireBusinessOwnerOrAdmin` ([business.ts:365-374](../../src/actions/business.ts#L365-L374)): the caller must be signed in, the business must exist, and the caller must own it or be an admin. The details are checked as in step 8, and files the business already has stay allowed.

**23.** [business.ts:385-410](../../src/actions/business.ts#L385-L410)

```ts
await db
  .update(businessesTable)
  .set({
    name: data.name,
    // …every other field
    // A resident's edit is a resubmission: it goes back to Pending for review, and its submission
    // date becomes now so it's listed first in the admin's newest-first list.
    ...(isAdmin
      ? {}
      : {
          status: "Pending" as const,
          handlerId: null,
          rejectionReason: null,
          rejectionAttachments: [],
          createdAt: new Date(),
        }),
    updatedAt: new Date(),
  })
```

Saves the new values. The owner isn't an admin, so the business goes back to Pending with no handler, as if just submitted. It drops out of other residents' lists until an admin verifies it again (steps 12-18). The resident's edit sends no notification and isn't audit logged.

**24.** [business.ts:416-431](../../src/actions/business.ts#L416-L431)

```ts
if (isAdmin) {
  await logAudit({
    action: "updated",
    entityType: "business",
    entityId: id,
    summary: `Edited ${formatReferenceNumber(id)} "${data.name}"`,
    changes: getAuditChanges(
      business,
      {
        ...data,
        customCategory: data.category === "Others" ? data.customCategory?.trim() || null : null,
      },
      BUSINESS_AUDIT_LABELS
    ),
  });
}
```

Skipped for the owner. An admin's edit keeps the status and is logged with the name, description, category, custom category, contact number and social link that changed (`BUSINESS_AUDIT_LABELS`, lines 355-362).

### Back in the browser

**25.** [edit-business-dialog.tsx:57-61](../../src/components/community-hub/dialogs/edit-business-dialog.tsx#L57-L61)

```tsx
const cleanupResults = await Promise.all([
  deleteRemovedFiles(business.photos as MediaItem[], uploadedPhotos),
  deleteRemovedFiles(business.permit as MediaItem[], uploadedPermit),
]);
return cleanupResults.some(Boolean);
```

Deletes from R2 the photos the owner removed and a permit they replaced, now that nothing points to them. Had the business been Rejected, step 23 would have cleared the rejection, so its attachments would be deleted too. Only the hours changed, so nothing is deleted.

**26.** [edit-business-dialog.tsx:63-69](../../src/components/community-hub/dialogs/edit-business-dialog.tsx#L63-L69) The lists fetch again, the toast says "Business updated successfully.", and the dialogs close. If a file couldn't be deleted in step 25, a second toast says so, but the edit is saved. The owner's card is badged as not verified again.

## Other paths

- **Rejecting.** In the **Set Status** tab, Rejected shows a form for a reason and up to 5 attachments. `useSaveStatus` uploads them under `community-hub/rejection-attachments`, and step 15 saves them ([lines 324-328](../../src/actions/business.ts#L324-L328)). Steps 16-17 notify and log with the reason. The owner sees the reason in Submission Info, edits the business, and step 23 resubmits it.
- **From the actions menu.** The ⋯ menu in the table and on each card also has **Set status**, even for finished businesses, which have no **Set Status** tab. Rejected opens `RejectBusinessDialog`, with the same form and hook. The other statuses save through the same hook right away, so an outdated table can't overwrite another admin's change. When that leaves Rejected, the hook deletes the rejection's attachments from R2 (`replacedFiles`), but only after the server accepted the change.
- **Opening a business from a link.** `?business=<id>` opens the details dialog everyone sees, and `?view=<id>` opens the Submission Info with the permit and review status, for the owner and admins. How the AI assistant's `?business=` links open is in [AI assistant](ai-assistant.md#asking-for-the-nearest-business), step 19.
- **Deleting.** `deleteBusiness` lets the owner delete their business in any status and admins delete any. It deletes the barangay's rejection attachments itself, as `updateBusiness` does when the owner edits, because residents can't delete files that admins uploaded. The browser then deletes the photos and permit. Only an admin's delete notifies the owner and is audit logged.
- **Encoding a walk-in.** With **Encode Walk-in**, an admin searches the RBIM for the resident in `EncodeWalkInDialog` ([encode-walk-in-dialog.tsx](../../src/components/walk-in/encode-walk-in-dialog.tsx)), then fills in the same form with `isWalkIn`, where the permit is optional. `encodeBusiness` saves it as Verified unless the admin picks another status. Who it belongs to works as in [Document requests](document-requests.md#other-paths). An owner with an account can edit and delete it as usual, without having to add a permit. Admins edit it for an owner without one.
