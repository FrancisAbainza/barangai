# Complaints, line by line

This traces the code behind complaints in the order it runs, jumping between files when the code does. It covers a resident filing a complaint (the AI picks its category and priority, and the app looks for complaints already filed nearby), a second resident following that complaint instead of filing their own, and an admin resolving it, which notifies both of them.

Line numbers are as of December 29, 2026. If they've shifted, search for the quoted code.

## Filing a complaint

The resident is verified. On `/portal/complaint`, they tap **File a Complaint**, enter "Clogged drainage" and a description, tap the spot on the map, add a photo and submit. Nobody has reported anything near it.

### In the browser

**1.** [resident-complaint.tsx:29-32](../../src/components/complaint/resident-complaint.tsx#L29-L32)

```tsx
<Button
  onClick={() => setIsReportDialogOpen(true)}
  className="gap-2 bg-white text-primary-deep hover:bg-white/90"
>
```

`setIsReportDialogOpen` comes from `useDialogParam("report-complaint")` (line 10), so it adds `?dialog=report-complaint` to the URL, and line 40 opens `ReportComplaintDialog` with it. A resident who isn't verified never gets here: the portal layout sends them to `/verification` ([layout.tsx:28](../../src/app/portal/layout.tsx#L28)).

**2.** [complaint-form.tsx:38-41](../../src/components/complaint/forms/complaint-form.tsx#L38-L41)

```tsx
} = useForm<ComplaintFormValues>({
  resolver: zodResolver(complaintFormSchema),
  defaultValues: { ...baseDefaults, ...defaultValues },
});
```

The form starts empty (`baseDefaults`, lines 21-25), unless the AI assistant's link filled in the subject or description ([report-complaint-dialog.tsx:49](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L49), passed in at line 124). There's no category or priority field: the AI picks them in step 12.

**3.** [map-picker.tsx:92-94](../../src/components/map-picker.tsx#L92-L94)

```tsx
const handleMapClick = (ev: MapMouseEvent) => {
  if (!ev.detail.latLng) return;
  resolveLocation(ev.detail.latLng);
```

The resident taps the map. Dragging the pin (line 97) or **Use current location** (line 83) end up in the same function.

**4.** [map-picker.tsx:74-75](../../src/components/map-picker.tsx#L74-L75)

```tsx
const address = geocoder ? await coordinatesToAddress(geocoder, coordinates) : "";
onChange({ coordinates, address });
```

Asks Google's Geocoder for the address at those coordinates ([geocoding.ts:12-15](../../src/lib/geocoding.ts#L12-L15)), then sets the form's `location` to `{ coordinates, address }`. If the lookup fails, the address is empty and the location still counts.

**5.** [complaint-form.tsx:85-93](../../src/components/complaint/forms/complaint-form.tsx#L85-L93)

```tsx
<FileUploadField
  label="Evidence"
  description="Upload photos or videos that support your complaint."
  files={field.value}
  onFilesChange={field.onChange}
  error={fieldState.error}
  maxFiles={5}
  accept={["images", "videos"]}
/>
```

The photo is kept in the browser as a `MediaItem` holding the `File`, the same as a document request's receipt ([Document requests](document-requests.md), step 6). It isn't uploaded yet, and won't be at all if the resident ends up following another complaint.

**6.** [complaint-form.tsx:44](../../src/components/complaint/forms/complaint-form.tsx#L44)

```tsx
<form onSubmit={handleSubmit(onSubmit)}>
```

**Submit Complaint** checks the values against `complaintFormSchema` ([complaint-schema.ts:54-61](../../src/schemas/complaint-schema.ts#L54-L61)): a subject of at least 3 characters, a description of at least 10, a location, and at most 5 files. They pass, so it calls `onSubmit`, which is [report-complaint-dialog.tsx:125-126](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L125-L126), `await submitComplaint(data)`.

**7.** [report-complaint-dialog.tsx:65-66](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L65-L66)

```tsx
// The duplicate check is a convenience, so it failing shouldn't stop the resident from filing.
const matches = await findSimilarComplaints(data.location).catch((): SimilarComplaint[] => []);
```

Asks the server for complaints already filed nearby. If that fails, it counts as no matches.

### On the server: complaints nearby

**8.** [complaints.ts:351-362](../../src/actions/complaints.ts#L351-L362)

```ts
const candidates = await db
  .select({ /* id, subject, description, category, status, location, createdAt */ })
  .from(complaintsTable)
  .where(and(...matchableBy(userId), notInArray(complaintsTable.id, followedComplaintIds(userId))));
```

Loads the complaints this resident could be shown. `matchableBy` ([line 326](../../src/actions/complaints.ts#L326)) keeps the ones that are Pending or In Progress, filed by someone else, and not about Noise, Domestic or Others (the comment above it says why). Complaints they already follow are left out. The complainant isn't selected, so it can't reach the browser.

**9.** [complaints.ts:364-372](../../src/actions/complaints.ts#L364-L372)

```ts
return candidates
  .map(({ location: candidateLocation, ...candidate }) => ({
    ...candidate,
    address: candidateLocation.address,
    distanceMeters: distanceInMeters(location.coordinates, candidateLocation.coordinates),
  }))
  .filter((candidate) => candidate.distanceMeters <= SIMILAR_COMPLAINT_RADIUS_METERS)
  .sort((a, b) => a.distanceMeters - b.distanceMeters)
  .slice(0, MAX_SIMILAR_COMPLAINTS);
```

Works out each one's straight-line distance from the picked spot ([geolocation.ts:4-12](../../src/lib/geolocation.ts#L4-L12)), keeps those within 150 m, and returns the nearest 3. It matches by distance only, since the AI may call the same drain Sanitation once and Environment the next time. Nothing is within 150 m, so it returns `[]`.

### Back in the browser

**10.** [report-complaint-dialog.tsx:67-70](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L67-L70)

```tsx
if (matches.length > 0) return { data, matches };

await createWithEvidence(data);
return null;
```

No matches, so it files the complaint right away. With matches, it would stop here and ask (see [Following an existing complaint](#following-an-existing-complaint)).

**11.** [report-complaint-dialog.tsx:36-45](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L36-L45)

```tsx
async function createWithEvidence(data: ComplaintFormValues) {
  const evidence = await uploadAddedFiles(data.evidence, "complaints/evidence");
  try {
    await createComplaint({ ...data, evidence });
  } catch (error) {
    // The form still has the files, and uploads them again if the resident tries again.
    await deleteRemovedFiles(evidence, []);
    throw error;
  }
}
```

Uploads the photo under `complaints/evidence` (how `uploadFile` works is in [Document requests](document-requests.md), step 8), then calls `createComplaint` with the form's values. If it can't be saved, the photo is deleted again.

### On the server: the AI's category and priority

**12.** [complaints.ts:45-49](../../src/actions/complaints.ts#L45-L49)

```ts
const result = await generateObject({
  model: textModel,
  schema: complaintInsightsSchema,
  abortSignal: AbortSignal.timeout(TRIAGE_TIMEOUT_MS),
  providerOptions: { openai: textModelOptions },
  prompt: `You are triaging a resident complaint submitted to a Philippine barangay (village) administrative office. …
```

`createComplaint` first runs `requireSubmitter`, which stops a signed-out caller, or a resident whose name and email no longer match the RBIM ([auth.ts:47-75](../../src/lib/auth.ts#L47-L75)). It checks the details again with the form's schema, and that the evidence is the resident's own upload. `censorFields` ([profanity.ts](../../src/lib/profanity.ts)) makes the copy to save, with swear words replaced by asterisks after their first letter. Then it calls `analyzeComplaint`, which sends the original subject and description to `gpt-6-luna` ([openai.ts:5](../../src/lib/openai.ts#L5)). `generateObject` makes the reply fit `complaintInsightsSchema` ([complaint-schema.ts:21-24](../../src/schemas/complaint-schema.ts#L21-L24)): one of the categories and one of Low, Medium, High or Urgent. The rubric in the prompt bases the priority on what happened, not on how upset the resident sounds. For a clogged drain it returns something like `{ category: "Sanitation", priority: "Medium" }`. If the AI can't be reached within 20 seconds, `analyzeComplaint` returns null and the complaint is saved as Others with High priority (`UNTRIAGED_INSIGHTS`), so an outage doesn't stop anyone from filing and an admin sees it early.

The priority decides a complaint's place in the admins' review queue (step 22), so it's worked out here instead of being accepted from the browser. An edit runs the same check again, and keeps the current category and priority if the AI can't be reached. If the new category is one that `matchableBy` leaves out, such as Domestic, the complaint's followers are removed, since it may now be about a specific person.

**13.** [complaints.ts:121-128](../../src/actions/complaints.ts#L121-L128)

```ts
await db.insert(complaintsTable).values({
  complainantId: userId,
  subject: data.subject,
  description: data.description,
  location: data.location,
  evidence: data.evidence,
  ...insights,
});
```

Saves the complaint, with the session's user as the complainant and the AI's category and priority. `status` defaults to Pending ([schema.ts:247](../../src/db/schema.ts#L247)). Filing sends no notification and isn't audit logged.

### Back in the browser

**14.** [report-complaint-dialog.tsx:57-61](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L57-L61), then [lines 72-74](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L72-L74)

```tsx
function handleCreated() {
  queryClient.invalidateQueries({ queryKey: ["complaints"] });
  toast.success("Complaint submitted successfully.");
  handleOpenChange(false);
}
```

`onSuccess` gets `null` from step 10, so it calls `handleCreated`. **My Complaints** fetches again and shows the complaint as Pending, and the dialog closes. If anything in steps 7-13 threw, lines 76-78 show "Failed to submit complaint. Please try again." and the form keeps what the resident entered.

## Following an existing complaint

A second resident reports the same drain, and taps a spot 40 m from the first complaint. Steps 1-9 run again for them. This time step 9 returns the first complaint.

### In the browser

**15.** [report-complaint-dialog.tsx:67](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L67)

```tsx
if (matches.length > 0) return { data, matches };
```

Returns before anything is uploaded or created, holding the resident's entries and the matches.

**16.** [report-complaint-dialog.tsx:72-73](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L72-L73)

```tsx
onSuccess: (submission) => {
  if (submission) setPending(submission);
```

`pending` is set, and the dialog re-renders:

- [report-complaint-dialog.tsx:111](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L111) The title becomes "Is this the same issue?".
- [report-complaint-dialog.tsx:122](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L122) The form is hidden, not removed, so **Back** returns to it with what the resident typed.
- [report-complaint-dialog.tsx:134](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L134) Each match shows its subject, status, description, address, distance (rounded to 10 m), category and filing date. It doesn't show who filed it.

**17.** [report-complaint-dialog.tsx:158](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L158)

```tsx
onClick={() => follow(match.id)}
```

The resident taps **This is the same issue**, which calls `followComplaint` (line 94).

### On the server

**18.** [complaints.ts:380-384](../../src/actions/complaints.ts#L380-L384)

```ts
const [complaint] = await db
  .select({ id: complaintsTable.id })
  .from(complaintsTable)
  .where(and(eq(complaintsTable.id, id), ...matchableBy(userId)));
if (!complaint) throw new Error("This complaint can no longer be followed.");
```

Checks again that the complaint is one this resident may follow (step 8's rules), since the id came from the browser and the complaint may have been resolved in the meantime.

**19.** [complaints.ts:386](../../src/actions/complaints.ts#L386)

```ts
await db.insert(complaintFollowersTable).values({ complaintId: id, userId }).onConflictDoNothing();
```

Adds a `complaint_followers` row. Following twice changes nothing.

### Back in the browser

**20.** [report-complaint-dialog.tsx:95-99](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L95-L99)

```tsx
onSuccess: () => {
  queryClient.invalidateQueries({ queryKey: ["complaints"] });
  toast.success("Added to My Complaints. You'll be notified when its status changes.");
  handleOpenChange(false);
},
```

The dialog closes. The second resident's own report was never created, and their photo was never uploaded.

**21.** **My Complaints** fetches again, through `getMyComplaints`:

- [complaints.ts:289](../../src/actions/complaints.ts#L289) `return fetchComplaintsPage([filedOrFollowedBy(userId)], offset, MY_COMPLAINTS_PAGE_SIZE, desc, userId);`
- [complaints.ts:279-281](../../src/actions/complaints.ts#L279-L281) `filedOrFollowedBy` matches the complaints they filed and the ones in `complaint_followers` for them, so the first resident's complaint is included.
- [complaints.ts:219](../../src/actions/complaints.ts#L219) `isFollowed` is true for a complaint someone else filed.
- [complaints.ts:244-254](../../src/actions/complaints.ts#L244-L254) For those, the complainant's id, name and email and the AI response plan are blanked on the server, and `isFollowing` is set, so the browser never receives them.

The complaint shows in their list read-only. Its actions menu offers **Remove from My Complaints** ([complaint-actions-menu.tsx:128-133](../../src/components/complaint/complaint-actions-menu.tsx#L128-L133)) instead of **Delete complaint**, which calls `unfollowComplaint` and deletes their notifications about it.

### The other choices

- **Submit as New Complaint** ([report-complaint-dialog.tsx:174](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L174)) calls `createWithEvidence` with the held entries, which runs steps 11-14.
- **Back** ([report-complaint-dialog.tsx:171](../../src/components/complaint/dialogs/report-complaint-dialog.tsx#L171)) clears `pending`, which shows the form again.

## Resolving it

An admin clears the drain, opens `/portal/complaint` and clicks **Review next** in the banner until this complaint opens. Then they set it to **Resolved** in the **Set Status** tab.

### In the browser

**22.** [admin-complaint.tsx:169-174](../../src/components/complaint/admin-complaint.tsx#L169-L174)

```tsx
const { queue, bannerProps, dialogProps } = useReviewQueue({
  domain: "complaints",
  loadQueue: getComplaintQueue,
  viewId,
  setViewId,
});
```

Runs the banner, the dialog it opens and the prompt for the next complaint. All four admin pages share this hook, and [Document requests](document-requests.md#marking-it-processing), steps 13-14, follows it line by line. Only the order differs: `getComplaintQueue` ([complaints.ts:533-555](../../src/actions/complaints.ts#L533-L555)) gets every Pending complaint and the In Progress ones that this admin is handling, the most urgent first, then the oldest. In Progress ones without a handler are in it too: `releaseSubmissions` ([release-submissions.ts:9](../../src/lib/release-submissions.ts#L9)) clears the handler when an admin is demoted, banned or deleted, so theirs go to every admin. Sorting by `priority` works because the enum lists Low to Urgent in that order.

**23.** [view-complaint-dialog.tsx:463-476](../../src/components/complaint/dialogs/view-complaint-dialog.tsx#L463-L476) and [set-complaint-status.tsx:33-38](../../src/components/complaint/set-complaint-status.tsx#L33-L38)

```tsx
<ComplaintResolutionForm
  onSubmit={(data) => saveStatus({ status: "Resolved", ...data })}
  secondaryButton={skipButton}
/>
```

Admins get the **Set Status** tab while the complaint is Pending or In Progress (`canSetStatus`, [line 96](../../src/components/complaint/dialogs/view-complaint-dialog.tsx#L96)). Resolved needs a message for the complainant, so choosing it shows this form. `complaintResolutionFormSchema` ([complaint-resolution-schema.ts:5-6](../../src/schemas/complaint-resolution-schema.ts#L5-L6)) requires the message, and the attachments are optional. The admin writes what was done and adds a photo of the cleared drain. Dismissed has a form for a reason, and In Progress only a button.

**24.** [use-save-status.ts:43-53](../../src/hooks/use-save-status.ts#L43-L53)

```ts
const uploaded = await uploadAddedFiles(attachments, uploadPrefix(status));

const result = await setStatus(
  status,
  message || uploaded.length > 0 ? { message: message ?? "", attachments: uploaded } : undefined
);
if (result?.error) {
  // The form still has the files, and uploads them again if the admin tries again.
  await deleteRemovedFiles(uploaded, []);
  throw new Error(result.error);
}
```

`saveStatus` comes from `useSetComplaintStatus` ([use-set-complaint-status.ts:8-22](../../src/hooks/use-set-complaint-status.ts#L8-L22)), a thin wrapper around this shared hook. It uploads the photo under `complaints/resolution-attachments`, then calls `setComplaintStatus` with the message, the photo's key and the `updatedAt` of the complaint that the admin is looking at.

### On the server

**25.** [complaints.ts:571-578](../../src/actions/complaints.ts#L571-L578)

```ts
const handlerId = await requireAdmin();

const [existing] = await db.select().from(complaintsTable).where(eq(complaintsTable.id, id));
if (!existing) return { error: "This complaint was deleted, so its status can't be changed." };
const changedError = getChangedSinceSeenError("complaint", existing, seenUpdatedAt);
if (changedError) return { error: changedError };
if (existing.status === status) return;
```

Throws unless the caller is an admin, and loads the complaint as it is before the change. If another admin changed its status while the dialog was open, `updatedAt` is different, so nothing is saved and the admin is told why ([review-queue.ts:44-53](../../src/lib/review-queue.ts#L44-L53)).

**26.** [complaints.ts:580-599](../../src/actions/complaints.ts#L580-L599)

```ts
const [updated] = await db
  .update(complaintsTable)
  .set({
    status,
    handlerId: status === "Pending" ? null : handlerId,
    updatedAt: new Date(),
    ...(status === "Resolved"
      ? details
        ? { resolutionMessage: details.message, resolutionAttachments: details.attachments ?? [] }
        : {}
      : { resolutionMessage: null, resolutionAttachments: [] }),
    ...(status === "Dismissed"
      ? // …the same for the dismissal
      : { dismissalReason: null, dismissalAttachments: [] }),
  })
  .where(and(eq(complaintsTable.id, id), eq(complaintsTable.status, existing.status)))
  .returning({ id: complaintsTable.id });
if (!updated) return { error: CHANGED_WHILE_SAVING_ERROR };
```

Saves Resolved with the admin as its handler, and the message and photo as the resolution. The dismissal fields are cleared. If another admin changed the status since step 25, it matches no row, so nothing is saved.

**27.** [complaints.ts:601-615](../../src/actions/complaints.ts#L601-L615)

```ts
const followers = await db
  .select({ userId: complaintFollowersTable.userId })
  .from(complaintFollowersTable)
  .where(eq(complaintFollowersTable.complaintId, id));

await notifyStatusChange({
  userId: existing.complainantId,
  followerIds: followers.map((follower) => follower.userId),
  // …
```

Loads the followers, the second resident among them, and notifies everyone. The complainant gets `Your complaint "Clogged drainage" is now Resolved.` and the follower gets `A complaint "Clogged drainage" you're following is now Resolved.` Each links to `/portal/complaint?view=<id>`. [Phone notifications](phone-notifications.md#sending-a-status-change) traces this line by line, from this call (its step 5) to the push reaching their phones.

**28.** [complaints.ts:617-623](../../src/actions/complaints.ts#L617-L623)

```ts
await logAudit({
  action: "status-changed",
  entityType: "complaint",
  entityId: id,
  summary: `Changed ${formatReferenceNumber(id)} "${existing.subject}" from ${existing.status} to ${status}`,
  changes: details ? [{ label: "Message", from: null, to: details.message }] : [],
});
```

Records the change on the Audit Logs page, with the resolution message ([audit.ts:112-137](../../src/lib/audit.ts#L112-L137)).

### Back in the browser

**29.** [use-save-status.ts:57-66](../../src/hooks/use-save-status.ts#L57-L66)

```ts
onSuccess: (_data, { status }) => {
  toast.success(successMessage(status));
},
// …
onSettled: () => {
  for (const key of queryKeys) queryClient.invalidateQueries({ queryKey: [key] });
},
```

The toast says "Complaint marked as Resolved.", the table and the banner load again, and the dialog closes. Since the complaint was opened from the banner, `NextSubmissionDialog` asks whether to go on with the next one. If the server returned an error, the toast shows it instead and the dialog stays open with the complaint as it is now.

When either resident opens the complaint from their notification, its Submission Info shows the resolution message and photo. The follower's copy still has no complainant details (step 21).

### From the actions menu

The ⋯ menu of each row also has **Set status**, even for finished complaints, which have no **Set Status** tab. Resolved and Dismissed open their own dialogs, with the same forms ([complaint-actions-menu.tsx:59-69](../../src/components/complaint/complaint-actions-menu.tsx#L59-L69)). Everything saves through `useSetComplaintStatus`, so an outdated table can't overwrite another admin's change either. When a complaint leaves Resolved or Dismissed, step 26 clears the message, and the hook then deletes the old attachments from R2 (`replacedFiles`). One that can't be deleted doesn't undo the change.

## Generating a response plan

Before acting on a complaint, an admin can open its Submission Info and tap **Generate Insight** on the AI Insight tab ([view-complaint-dialog.tsx:405](../../src/components/complaint/dialogs/view-complaint-dialog.tsx#L405)).

**30.** [view-complaint-dialog.tsx:111-119](../../src/components/complaint/dialogs/view-complaint-dialog.tsx#L111-L119)

```tsx
mutationFn: (id: number) =>
  generateComplaintInsight({
    id,
    subject: complaint.subject,
    description: complaint.description,
    category: complaint.category,
    priority: complaint.priority,
    location: complaint.location,
  }),
```

Sends the complaint's details to the server action.

**31.** [complaints.ts:85-102](../../src/actions/complaints.ts#L85-L102)

```ts
await requireAdmin();

const { object } = await generateObject({
  model: textModel,
  schema: complaintAiInsightSchema,
  providerOptions: { openai: textModelOptions },
  prompt: `You are assisting officials at a Philippine barangay (village) administrative office in planning their response to a resident complaint. …`,
});

await db.update(complaintsTable).set({ aiInsight: object }).where(eq(complaintsTable.id, data.id));
```

Admins only. `gpt-6-luna` fills in `complaintAiInsightSchema` ([complaint-schema.ts:30-50](../../src/schemas/complaint-schema.ts#L30-L50)): a budget range, manpower, a timeframe, a suggested solution, resources, a public safety risk level and prevention advice. The result is saved on the complaint, replacing any earlier one. It isn't audit logged.

**32.** [view-complaint-dialog.tsx:129-131](../../src/components/complaint/dialogs/view-complaint-dialog.tsx#L129-L131)

```tsx
const isInsightForThis = insightComplaintId === complaint.id;
// …
const insight = (isInsightForThis && generatedInsight) || complaint.aiInsight;
```

The dialog shows the new plan straight from the mutation's result, if it's for the complaint that's open (**Skip for now** may have moved on to another one), while `onSuccess` (lines 120-122) refetches the lists so the saved one is there next time. Residents never see it, since the AI Insight tab is only rendered for admins (line 388). A follower's copy of the complaint doesn't have it at all (step 21), but the complainant's own copy does, hidden only by that check.

## Encoding a walk-in

With **Encode Walk-in**, an admin searches the RBIM for the resident in `EncodeWalkInDialog` ([encode-walk-in-dialog.tsx](../../src/components/walk-in/encode-walk-in-dialog.tsx)), then fills in the same form with `isWalkIn`. `encodeComplaint` shares `insertComplaint` with `createComplaint`, so the AI sets its category and priority too. The admin can pick a status other than Pending, with a message for Resolved or a reason for Dismissed. There's no "same issue?" step, since a walk-in resident can't follow a complaint. Who it belongs to works as in [Document requests](document-requests.md#other-paths). A resident with an account can't edit or delete it, and `fetchComplaintsPage` leaves out who encoded it for followers.
