# Document requests, line by line

This traces the code behind document requests in the order it runs, jumping between files when the code does. It follows one Barangay Clearance from the resident's form to the soft copy they download: the resident submitting it, an admin marking it Processing and then Ready for Pickup with the soft copy attached, and the resident opening it, which marks it Claimed.

The other six document types follow the same path with their own dialog and form. Each can take supporting documents, which are uploaded the same way as the receipt here. Only Additional Transactions (Tel Net Tower and Fiber Optic Cable) is also paid for with a receipt.

Line numbers are as of December 29, 2026. If they've shifted, search for the quoted code.

## Submitting a request

The resident is verified. On `/portal/document-request`, they tap the **Barangay Clearance** tile, pick "Clearance for Local Employment", choose **Online Soft Copy**, upload a screenshot of their GCash payment and submit.

### In the browser

**1.** [resident-document-request.tsx:154-155](../../src/components/document-request/resident-document-request.tsx#L154-L155)

```tsx
onClick={() => {
  if (name === CLEARANCE_DOCUMENT_NAME) setIsClearanceDialogOpen(true);
```

`setIsClearanceDialogOpen` comes from `useDialogParam("clearance-request")` (line 102), so it adds `?dialog=clearance-request` to the URL ([use-dialog-param.ts:26-35](../../src/hooks/use-dialog-param.ts#L26-L35)), and the dialog reads its open state from there. That's also how the AI assistant's form links open it.

A resident who isn't verified never sees the tiles: the portal layout sends them to `/verification` ([layout.tsx:28](../../src/app/portal/layout.tsx#L28)).

**2.** [resident-document-request.tsx:255-259](../../src/components/document-request/resident-document-request.tsx#L255-L259)

```tsx
<ClearanceDocumentRequestDialog
  documentName={CLEARANCE_DOCUMENT_NAME}
  open={isClearanceDialogOpen}
  onOpenChange={setIsClearanceDialogOpen}
/>
```

The dialog opens.

**3.** [clearance-document-request-form.tsx:71-74](../../src/components/document-request/forms/clearance-document-request-form.tsx#L71-L74)

```tsx
} = useForm<ClearanceDocumentRequestFormValues>({
  resolver: zodResolver(clearanceDocumentRequestFormSchema),
  defaultValues: normalizeClearanceRequestValues({ ...baseDefaults, ...defaultValues }),
});
```

The form starts with the first purpose and **Pickup at Barangay Hall** (`baseDefaults`, lines 48-55). `defaultValues` is what the AI assistant filled in, from `useDialogPrefill` ([clearance-document-request-dialog.tsx:24](../../src/components/document-request/dialogs/clearance-document-request-dialog.tsx#L24)), and is empty when the tile opened it.

**4.** [clearance-document-request-form.tsx:83-92](../../src/components/document-request/forms/clearance-document-request-form.tsx#L83-L92)

```tsx
const { data: settings } = useQuery({
  queryKey: ["barangay-settings"],
  queryFn: () => getBarangaySettings(),
});
const gcashNumber = settings?.gcashNumber ?? DEFAULT_GCASH_NUMBER;
const gcashAccountName = settings?.gcashAccountName ?? DEFAULT_GCASH_ACCOUNT_NAME;
const purposeFees = {
  ...DEFAULT_CLEARANCE_PURPOSE_FEES,
  ...settings?.clearancePurposeFees,
};
```

Loads the fees and the GCash account admins set in Barangay Settings, falling back to the defaults until they arrive. `feeLabel` (lines 98-102) puts each purpose's fee in the dropdown, or "Free" for a free purpose, and lines 140-142 show the amount due for the one picked.

**5.** [clearance-document-request-form.tsx:76-81](../../src/components/document-request/forms/clearance-document-request-form.tsx#L76-L81)

```tsx
const purpose = watch("purpose");
const canClaimFreeCertification = isPaidClearancePurpose(purpose);
const eligibleForFreeCertification =
  canClaimFreeCertification && watch("eligibleForFreeCertification");
const feeIsWaived = isClearanceFeeWaived(purpose, eligibleForFreeCertification);
const isPickup = watch("receiveVia") === PICKUP_DELIVERY_METHOD;
```

These re-run whenever the resident changes the purpose or delivery method. The purpose is a paid one, so the form asks whether the resident is eligible for a free certification, such as a PWD or senior citizen (lines 148-191). They aren't. With "Clearance for Local Employment" and Online Soft Copy, `feeIsWaived` and `isPickup` are both false:

- Line 243 shows the receipt field, since there's a fee. Lines 252-254 leave out "(optional)", since it isn't a pickup.

**6.** [file-uploader.tsx:166-175](../../src/components/file-uploader.tsx#L166-L175)

```tsx
const toAdd: MediaItem[] = acceptedFiles
  .slice(0, remaining)
  .map((file) => ({
    file,
    name: file.name,
    type: classifyFile(file),
    size: file.size,
    contentType: file.type || undefined,
  }));
onFilesChange([...files, ...toAdd]);
```

The resident drops their screenshot on the uploader. It becomes a `MediaItem` holding the `File` itself, and the form field (`paymentReceipt`) holds the list. Nothing is uploaded yet. Files are uploaded only on submit, so a form the resident abandons leaves nothing in storage.

Adding it also calls `readAddedReceipt` ([use-receipt-reading.ts](../../src/hooks/use-receipt-reading.ts)), which has the AI read a smaller copy of the image. `ReceiptReadingNotice` shows the amount and reference number it found. If the receipt can't be accepted, such as one for less than the fee or one that was already used, the field shows why (`getReceiptError` in [payment-receipt.ts](../../src/lib/payment-receipt.ts)) and the form doesn't submit until the resident uploads another.

**7.** [clearance-document-request-form.tsx:107-110](../../src/components/document-request/forms/clearance-document-request-form.tsx#L107-L110)

```tsx
onSubmit={handleSubmit(async (data) => {
  if (!feeIsWaived && receipt.error) return;
  await onSubmit(normalizeClearanceRequestValues(data));
})}
```

**Submit Request** runs `handleSubmit`, which checks the values against `clearanceDocumentRequestFormSchema` first:

- [clearance-document-request-schema.ts:58-68](../../src/schemas/clearance-document-request-schema.ts#L58-L68) A paid purpose delivered as a soft copy needs a receipt. Without one, the field shows "Upload your GCash payment receipt" and nothing is sent. The rest of `superRefine` (lines 70-92) requires supporting documents for a business clearance, and proof for a free certification.

The values pass and the receipt has no problem, so `onSubmit` runs. `normalizeClearanceRequestValues` (lines 99-114 of the schema file) drops a receipt or proof added before switching to a purpose that doesn't need it. Line 112's `fieldset disabled={isSubmitting}` locks the form until it finishes.

**8.** [clearance-document-request-dialog.tsx:28-34](../../src/components/document-request/dialogs/clearance-document-request-dialog.tsx#L28-L34)

```tsx
const paymentReceipt = await Promise.all(
  data.paymentReceipt.map(async (item) => {
    if (!item.file) return item;
    const key = await uploadFile(item.file, "document-requests/payment-receipts");
    return { ...item, key, file: undefined };
  })
);
```

`onSubmit` is the dialog's `submitRequest` mutation (lines 26-27). It uploads each file still in the browser and swaps the `File` for the key it was stored under. Lines 35-48 do the same for supporting documents and proof of eligibility, which this request has none of. `uploadFile` runs:

- [storage.ts:37-41](../../src/lib/storage.ts#L37-L41) POSTs `{ prefix, name, type }` to `/api/r2`, asking where to put the file.
- [r2/route.ts:34-35](../../src/app/api/r2/route.ts#L34-L35) On the server: a signed-out request gets 401.
- [r2/route.ts:38-40](../../src/app/api/r2/route.ts#L38-L40) The prefix must be one listed in `storage.ts` (lines 5-32), or it gets 400.
- [r2/route.ts:44](../../src/app/api/r2/route.ts#L44) The server makes the key: `document-requests/payment-receipts/<userId>/<random id>-<file name>`. The browser doesn't choose it, so an upload can't overwrite another file, and the user id in it shows whose file it is.
- [r2/route.ts:45-47](../../src/app/api/r2/route.ts#L45-L47) Only admins may upload under the public prefixes and the admin-only ones, such as the RBIM workbook's. This one is neither.
- [r2/route.ts:49-61](../../src/app/api/r2/route.ts#L49-L61) signs a URL that lets its holder `PUT` that one key in R2 for 60 seconds, and returns it with the key.
- [storage.ts:45-46](../../src/lib/storage.ts#L45-L46) Back in the browser, it `PUT`s the file straight to R2 with that URL, so the file never passes through the app's server. If R2 refuses it, this throws and the request isn't saved.
- [storage.ts:47](../../src/lib/storage.ts#L47) returns the key.

**9.** [clearance-document-request-dialog.tsx:50-59](../../src/components/document-request/dialogs/clearance-document-request-dialog.tsx#L50-L59)

```tsx
const result = await createDocumentRequest({
  documentType: "Barangay Clearance",
  purpose: data.purpose,
  paymentReceipt,
  supportingDocuments,
  proofOfEligibility,
  eligibleForFreeCertification: data.eligibleForFreeCertification,
  receiveVia: data.receiveVia,
});
return result?.error;
```

`createDocumentRequest` is a server action, so this sends a request to the server and waits for it. The reference number isn't sent: the server reads it from the receipt itself.

### On the server

**10.** [document-requests.ts:122](../../src/actions/document-requests.ts#L122)

```ts
const { userId } = await requireSubmitter();
```

Runs `requireSubmitter()`:

- [auth.ts:48-49](../../src/lib/auth.ts#L48-L49) reads the Clerk session, and stops a signed-out request.
- [auth.ts:50-73](../../src/lib/auth.ts#L50-L73) A resident must have a `resident_profiles` row, or it throws "Resident Credentials required". Their primary email and name must also still match a record in the RBIM (`verifyResidentIdentityAgainstRBIM`). The portal layout already checked that they're verified, but anyone can call a server action directly.
- [auth.ts:74](../../src/lib/auth.ts#L74) returns the user id.

**11.** [document-requests.ts:123-148](../../src/actions/document-requests.ts#L123-L148)

```ts
const parsed = parseDocumentRequest(documentType, input, userId);
if ("error" in parsed) return { error: parsed.error };
const data = parsed.values;

const payment = await checkPayment(data);
if ("error" in payment) return { error: payment.error };

const [created] = await db
  .insert(documentRequestsTable)
  .values({
    documentType,
    requesterId: userId,
    // …
    ...payment,
    // …
    receiveVia: data.receiveVia,
  })
  // Another request used the same receipt after the check above.
  .onConflictDoNothing()
  .returning({ id: documentRequestsTable.id });
if (!created) return { error: PAYMENT_REFERENCE_NUMBER_USED_ERROR };
```

`parseDocumentRequest` (lines 67-91) checks the request again with the form's own schema (`FORM_SCHEMAS`), since anyone can call a server action without the form. It also replaces swear words in the typed fields with asterisks (`censorFields`, [profanity.ts](../../src/lib/profanity.ts)). A made-up purpose or a missing receipt is refused, and so is a file that isn't the resident's own upload (`assertOwnUploads`, [submission-files.ts](../../src/lib/submission-files.ts)). After the payment check, it saves the request. The requester is the session's user, not anything the browser sent. `status` defaults to Pending ([schema.ts:212](../../src/db/schema.ts#L212)), with no handler. The fee isn't stored. Submitting sends no notification and isn't audit logged.

`checkPayment` (lines 93-118) works out the purpose's fee from the settings, and `checkReceipt` ([receipt-check.ts](../../src/lib/receipt-check.ts)) has the AI read the uploaded file and applies the same rules as the form. Both look for the reference number with `findPaymentReferenceUse` ([payment-reference-check.ts](../../src/lib/payment-reference-check.ts)). A receipt that breaks a rule, or was already used for another document request or court reservation by anyone, is returned as `{ error }`, and the dialog shows it. Rejected submissions don't count, since their resident submits again with the same payment. Each table also has a unique index on the number, so of two requests sent at the same moment, only one is saved (`onConflictDoNothing`).

The reference number is saved with the request. So are the problems the AI is less sure of, such as a recipient name that doesn't match the barangay's GCash account, in `receiptIssues`, which only admins see in the Submission Info. If the AI is unavailable, the resident is asked to try again.

### Back in the browser

**12.** [clearance-document-request-dialog.tsx:61-69](../../src/components/document-request/dialogs/clearance-document-request-dialog.tsx#L61-L69)

```tsx
onSuccess: (error) => {
  if (error) {
    toast.error(error);
    return;
  }
  queryClient.invalidateQueries({ queryKey: ["document-requests"] });
  toast.success("Request submitted successfully.");
  onOpenChange(false);
},
```

If step 11 returned an error, such as a refused receipt, the toast shows it and the dialog stays open. It didn't, so this marks every `["document-requests"]` query stale, so **My Requests** fetches again (`getMyDocumentRequests`, [resident-document-request.tsx:127-132](../../src/components/document-request/resident-document-request.tsx#L127-L132)) and the new request shows at the top as Pending. `onOpenChange(false)` removes `?dialog=` from the URL, which closes the dialog.

If anything in steps 8-11 threw, lines 70-72 show "Failed to submit request. Please try again." and the dialog stays open with the resident's entries. A receipt already uploaded in step 8 stays in R2 with nothing pointing to it, which is harmless.

## Marking it Processing

An admin opens `/portal/document-request` and clicks **Review next** in the banner. It opens the request (DR-12), and after checking it, the admin sets it to **Processing** in the **Set Status** tab.

### In the browser

**13.** [use-review-queue.ts:27-31](../../src/hooks/use-review-queue.ts#L27-L31)

```ts
const { data: queue, dataUpdatedAt, refetch } = useQuery({
  queryKey: [domain, "admin", "queue"],
  queryFn: () => loadQueue(seenIds.current),
  refetchInterval: 60_000,
});
```

The page calls this shared hook, `useReviewQueue`, with `getDocumentRequestQueue` as `loadQueue` ([admin-document-request.tsx:156-161](../../src/components/document-request/admin-document-request.tsx#L156-L161)). It loads what the banner and the stat cards below it show, and loads it again every minute.

On the server, `getDocumentRequestQueue` ([document-requests.ts:390-414](../../src/actions/document-requests.ts#L390-L414)) gets every Pending request and the Processing ones that this admin is handling, oldest first. Another admin's are only in the table. If that admin is demoted, banned or deleted, `releaseSubmissions` ([release-submissions.ts:9](../../src/lib/release-submissions.ts#L9)) clears the handler, and the query includes ones without a handler, so theirs come up for every admin. `buildReviewQueue` ([review-queue.ts:15-39](../../src/lib/review-queue.ts#L15-L39)) then picks the next one, the first that isn't in `seenIds`, the requests that the admin already skipped or saved. Otherwise, one that was just set to Processing would come right back. The banner always shows the first one in the queue, and `next` is for the prompt in step 21.

`SubmissionQueueBanner` shows that as "5 requests to review" and "Next: Barangay Clearance for Juan Dela Cruz, submitted December 28, 2026" (`nextRequestLabel`, [lib/pages/document-requests.ts:77-83](../../src/lib/pages/document-requests.ts#L77-L83)).

**14.** [use-review-queue.ts:40-59](../../src/hooks/use-review-queue.ts#L40-L59)

```ts
async function reviewNext() {
  // …
  const { data: latestQueue, isError } = await refetch();
  // …
  const next = latestQueue?.next;
  if (!next) {
    toast.info("There's nothing else to review.");
    return;
  }

  queryClient.setQueryData([domain, "admin", "view", next.id], next);
  setSavedAt(null);
  setQueuedId(next.id);
  setViewId(next.id);
}
```

**Review next** in the banner empties `seenIds` first (`bannerProps.onReviewNext`, [lines 69-72](../../src/hooks/use-review-queue.ts#L69-L72)), so it always starts from the beginning of the queue. Then this loads the queue again, so it goes past a request that another admin has finished since. The request goes into the cache under the key that the page reads ([admin-document-request.tsx:151](../../src/components/document-request/admin-document-request.tsx#L151)), so the dialog doesn't have to fetch it, and `setViewId` adds `?view=12` to the URL, which opens the dialog. `queuedId` keeps which request was opened from the banner, for step 21. Clicking a row in the table only calls `setViewId` ([line 365](../../src/components/document-request/admin-document-request.tsx#L365)).

**15.** [view-document-request-dialog.tsx:372-376](../../src/components/document-request/dialogs/view-document-request-dialog.tsx#L372-L376)

```tsx
{canSetStatus && (
  // Stays mounted, so going back to check the request keeps what was typed here.
  <TabsContent value="status" forceMount className="pt-2 data-[state=inactive]:hidden">
    <SetDocumentRequestStatus
      request={request}
```

The first two tabs show the request and the requester. Admins also get **Set Status** while the request is Pending or Processing (`canSetStatus`, line 94). With `forceMount`, a half-typed reason is still there after going back to check the receipt. If the request itself changes, the `key` on line 127 starts the tabs over with empty forms.

The tab also has **Skip for now** if the request was opened from the banner and isn't the only one left. `onSkip` ([use-review-queue.ts:97-103](../../src/hooks/use-review-queue.ts#L97-L103)) adds it to `seenIds` and opens the next one, without saving anything.

**16.** [use-save-status.ts:43-53](../../src/hooks/use-save-status.ts#L43-L53)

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

Processing asks for nothing, so picking it only shows a button, which calls `saveStatus({ status: "Processing" })` ([set-document-request-status.tsx:37](../../src/components/document-request/set-document-request-status.tsx#L37)). `saveStatus` comes from `useSetDocumentRequestStatus` ([use-set-document-request-status.ts:8-24](../../src/hooks/use-set-document-request-status.ts#L8-L24)), which wraps this shared hook, `useSaveStatus`, and passes it `setDocumentRequestStatus` as `setStatus`. All three choices in the tab save through it. Here there's nothing to upload and no message, so it only sends the status, and the `updatedAt` of the request that the admin is looking at.

### On the server

**17.** [document-requests.ts:462-475](../../src/actions/document-requests.ts#L462-L475)

```ts
const handlerId = await requireAdmin();
// …
const [existing] = await db
  .select()
  .from(documentRequestsTable)
  .where(eq(documentRequestsTable.id, id));
if (!existing) return { error: "This request was deleted, so its status can't be changed." };
const changedError = getChangedSinceSeenError("request", existing, seenUpdatedAt);
if (changedError) return { error: changedError };
if (existing.status === status) return;
```

Throws unless the caller is an admin ([auth.ts:16-21](../../src/lib/auth.ts#L16-L21)), and returns their id. Then it loads the request as it is now. Editing a request or changing its status always sets a new `updatedAt`, so a different one means that the resident edited it, or another admin handled it, while the dialog was open. Nothing is saved then, and `getChangedSinceSeenError` ([review-queue.ts:44-53](../../src/lib/review-queue.ts#L44-L53)) tells the admin which of the two happened.

**18.** [document-requests.ts:497-521](../../src/actions/document-requests.ts#L497-L521)

```ts
const [updated] = await db
  .update(documentRequestsTable)
  .set({
    status,
    handlerId: status === "Pending" ? null : handlerId,
    // …
    claimedAt: status === "Claimed" ? new Date() : null,
    updatedAt: new Date(),
    // …
    ...(status === "Ready for Pickup" || status === "Claimed"
      ? details
        ? { pickupMessage: details.message, pickupAttachments: details.attachments ?? [] }
        : {}
      : { pickupMessage: null, pickupAttachments: [] }),
    // …
  })
```

Saves Processing, with the admin as its handler. That's what the "Only show requests I'm handling" filter and the AI assistant's `getHandledSubmissions` go by. Processing is neither Ready for Pickup, Claimed nor Rejected, so the pickup and rejection details are cleared (lines 512 and 517).

**19.** [document-requests.ts:523-531](../../src/actions/document-requests.ts#L523-L531)

```ts
await notifyStatusChange({
  userId: existing.requesterId,
  actorId: handlerId,
  type: "document-request",
  referenceId: id,
  subject: `${existing.documentType} request`,
  previousStatus: existing.status,
  status,
});
```

Notifies the requester: "Your Barangay Clearance request is now Processing.", linking to `/portal/document-request?view=12`. From here it's the same code as a complaint's status change, line by line in [Phone notifications](phone-notifications.md#sending-a-status-change) (steps 6-20): it saves the in-app notification, and pushes to the resident's phone after the response has gone out.

**20.** [document-requests.ts:533-539](../../src/actions/document-requests.ts#L533-L539)

```ts
await logAudit({
  action: "status-changed",
  entityType: "document-request",
  entityId: id,
  summary: `Changed ${formatReferenceNumber(id)} (${existing.documentType}) from ${existing.status} to ${status}`,
  changes: details ? [{ label: "Message", from: null, to: details.message }] : [],
});
```

Records "Changed DR-12 (Barangay Clearance) from Pending to Processing" on the Audit Logs page. `logAudit` ([audit.ts:112-137](../../src/lib/audit.ts#L112-L137)) reads the admin and their role from the session and inserts an `audit_logs` row. There's no message, so there are no changes.

### Back in the browser

**21.** [use-save-status.ts:57-71](../../src/hooks/use-save-status.ts#L57-L71)

```ts
onSuccess: (_data, { status }) => {
  toast.success(successMessage(status));
},
// …
onSettled: () => {
  for (const key of queryKeys) queryClient.invalidateQueries({ queryKey: [key] });
},
// …
  await mutateAsync(change, { onSuccess: onSaved }).catch(() => {});
```

The toast says "Request marked as Processing.", and the table and the banner load again. Then `onSaved` closes the dialog and calls `onStatusSaved` ([view-document-request-dialog.tsx:377-380](../../src/components/document-request/dialogs/view-document-request-dialog.tsx#L377-L380)).

`onStatusSaved` ([use-review-queue.ts:91-96](../../src/hooks/use-review-queue.ts#L91-L96)) adds DR-12 to `seenIds` and loads the queue again. The request was opened from the banner, so its id is `queuedId`, and `NextSubmissionDialog` opens. It shows how many are left and which one is next, once the queue has loaded again after the save (`dataUpdatedAt < savedAt`, [line 79](../../src/hooks/use-review-queue.ts#L79)). **Review next** in the prompt goes back to step 14. This time, the admin clicks **Done for now**.

If the server returned an error instead, the toast shows it and the dialog stays open. The request loads again then too, so the dialog shows it as it is now.

## Marking it Ready for Pickup

DR-12 is still one of this admin's requests to review, since they're the one handling it. The next time they click **Review next** in the banner, it starts from the beginning of the queue again, so DR-12 comes up again. The clearance is prepared by now.

### In the browser

**22.** [view-document-request-dialog.tsx:126-129](../../src/components/document-request/dialogs/view-document-request-dialog.tsx#L126-L129)

```tsx
<Tabs
  key={canSetStatus ? `${request.id}-${request.updatedAt.getTime()}` : request.id}
  defaultValue="request"
>
```

The dialog opens on **Request Info** again, and the admin goes to the **Set Status** tab. **Ready for Pickup** is already chosen there, and Processing isn't offered again.

**23.** [document-request-pickup-schema.ts:7-14](../../src/schemas/document-request-pickup-schema.ts#L7-L14)

```ts
export function getDocumentRequestPickupFormSchema(isSoftCopy: boolean) {
  const attachments = z.array(z.custom<MediaItem>());

  return z.object({
    message: z.string().min(1, "Enter a message for the requester"),
    attachments: isSoftCopy ? attachments.min(1, SOFT_COPY_REQUIRED_ERROR) : attachments,
  });
}
```

The form's message is already filled in with "Your Barangay Clearance request is ready. The soft copy is attached." (`defaultPickupMessage`, [lib/pages/document-requests.ts:67-74](../../src/lib/pages/document-requests.ts#L67-L74)), and the admin can change it. They drop the clearance's PDF on the uploader ([document-request-pickup-form.tsx:64-80](../../src/components/document-request/forms/document-request-pickup-form.tsx#L64-L80), up to 5 files). A soft copy needs at least one file, since that's the document the resident receives. For a pickup, attachments are optional.

**24.** [use-save-status.ts:43](../../src/hooks/use-save-status.ts#L43)

```ts
const uploaded = await uploadAddedFiles(attachments, uploadPrefix(status));
```

Uploads the PDF under `document-requests/pickup-attachments`. `uploadAddedFiles` ([storage.ts:50-61](../../src/lib/storage.ts#L50-L61)) uploads each new file the same way as the receipt in step 8.

**25.** The hook calls the same server action as in step 16, this time with `details`: the message and the uploaded file. If the server returns an error, line 51 deletes the file it just uploaded, because trying again uploads it again.

### On the server

**26.** Step 17 runs again. Then:

[document-requests.ts:480-487](../../src/actions/document-requests.ts#L480-L487)

```ts
if (
  status === "Ready for Pickup" &&
  existing.receiveVia === ONLINE_SOFT_COPY_DELIVERY_METHOD &&
  details &&
  !details.attachments?.length
) {
  return { error: SOFT_COPY_REQUIRED_ERROR };
}
```

The server also refuses a soft copy without a file. This one has it, so step 18 saves the message and the PDF's key on the request (line 510).

**27.** Step 19 notifies the resident: "Your Barangay Clearance request is now Ready for Pickup." Step 20 logs it with the message as a change (line 538), so the Audit Logs page shows what the admin told the resident.

**28.** Step 21 runs again: the toast says "Request marked as Ready for Pickup.", the table and the banner load again, and the dialog closes. `NextSubmissionDialog` opens again. After the last one of the round, it only closes, and says how many are still unfinished. If the admin had opened the request from the table instead, nothing would ask about the next one.

## The resident opens it

The resident taps the notification, which opens `/portal/document-request?view=12`.

### In the browser

**29.** [resident-document-request.tsx:114-119](../../src/components/document-request/resident-document-request.tsx#L114-L119)

```tsx
const [viewId, setViewId] = useViewParam();
const { data: fetchedRequest } = useQuery({
  queryKey: ["document-requests", "view", viewId],
  queryFn: () => getDocumentRequestById(viewId!),
  enabled: viewId !== null,
});
```

`useViewParam` reads `12` from `?view=` ([use-view-param.ts:24-26](../../src/hooks/use-view-param.ts#L24-L26)), and the query fetches that request. On the server, `getDocumentRequestById` ([document-requests.ts:302-311](../../src/actions/document-requests.ts#L302-L311)) adds `requesterId = <the user>` for residents (line 307), so a resident can't open someone else's request by changing the number.

**30.** [resident-document-request.tsx:136](../../src/components/document-request/resident-document-request.tsx#L136) and [lines 281-283](../../src/components/document-request/resident-document-request.tsx#L281-L283)

```tsx
const viewedRequest = myRequests.find((request) => request.id === viewId) ?? fetchedRequest;
// …
{viewedRequest && viewId !== null && (
  <ViewDocumentRequestDialog request={viewedRequest} open onOpenChange={(open) => !open && setViewId(null)} />
)}
```

Uses the request from **My Requests** if it's already loaded, or the fetched one, and opens its Submission Info dialog. Clicking the row in **My Requests** sets `?view=12` too (line 208), and lands here the same way.

**31.** [view-document-request-dialog.tsx:100-108](../../src/components/document-request/dialogs/view-document-request-dialog.tsx#L100-L108)

```tsx
const shouldClaimSoftCopy =
  open &&
  request.requesterId === user?.id &&
  request.status === "Ready for Pickup" &&
  request.receiveVia === ONLINE_SOFT_COPY_DELIVERY_METHOD;

useEffect(() => {
  if (shouldClaimSoftCopy) claimSoftCopy();
}, [shouldClaimSoftCopy, claimSoftCopy]);
```

The dialog is open, the viewer is the requester, and it's a Ready for Pickup soft copy, so opening it counts as receiving it. Once the dialog has rendered, the effect calls `claimSoftCopy`, which calls the server action (line 97). An admin opening the same dialog doesn't claim it.

### On the server

**32.** [document-requests.ts:548-558](../../src/actions/document-requests.ts#L548-L558)

```ts
await db
  .update(documentRequestsTable)
  .set({ status: "Claimed", readyForPickupAt: null, claimedAt: new Date(), updatedAt: new Date() })
  .where(
    and(
      eq(documentRequestsTable.id, id),
      eq(documentRequestsTable.requesterId, userId),
      eq(documentRequestsTable.status, "Ready for Pickup"),
      eq(documentRequestsTable.receiveVia, ONLINE_SOFT_COPY_DELIVERY_METHOD)
    )
  );
```

Marks it Claimed, but only if it's still the caller's own Ready for Pickup soft copy. The conditions are in the `WHERE`, so a call for any other request updates no rows. The pickup message and the PDF stay. This change sends no notification and isn't audit logged.

### Back in the browser

**33.** [view-document-request-dialog.tsx:98](../../src/components/document-request/dialogs/view-document-request-dialog.tsx#L98) `onSuccess` marks `["document-requests"]` stale. Both queries in step 29 fetch again, so the dialog and **My Requests** show Claimed, and `shouldClaimSoftCopy` is now false, so the effect doesn't run again.

**34.** [view-document-request-dialog.tsx:242-260](../../src/components/document-request/dialogs/view-document-request-dialog.tsx#L242-L260)

```tsx
{(request.pickupMessage || pickupAttachments.length > 0) && (
  // …
    {request.pickupMessage && <p className="text-sm">{request.pickupMessage}</p>}

    {pickupAttachments.length > 0 && (
      // …
        <MediaPreviewList items={pickupAttachments} />
```

The **Ready for Pickup** box shows the admin's message and the PDF. Its link is `fetchFile(key)` ([storage.ts:63-65](../../src/lib/storage.ts#L63-L65)), `/api/r2?key=…`. Opening it runs [r2/route.ts:64-86](../../src/app/api/r2/route.ts#L64-L86): a private key needs a signed-in user, and the route redirects to an R2 link signed for an hour.

## Other paths

- **Pickup instead of a soft copy.** At step 5, `isPickup` is true. The receipt is optional, since the resident can pay at the hall. Opening Submission Info doesn't claim a pickup. Instead, when the resident collects it, the admin picks **Set status → Claimed** in the actions menu: step 18 sets `claimedAt` (line 504) and, with no `details`, keeps the pickup message and attachments (line 511).
- **Expiring.** Step 18 sets `readyForPickupAt` for a pickup (lines 502-503). Once a day, a Vercel cron calls [expire-document-requests/route.ts](../../src/app/api/cron/expire-document-requests/route.ts), which sets every pickup that has been Ready for Pickup for 7 days to Expired. Soft copies don't expire. `returning` gives it only the rows it changed, so a repeated run notifies nobody twice. `notifyStatusChange` gets no `actorId`, because no user made the change.
- **Rejecting.** In the **Set Status** tab, Rejected works like steps 23-25 with a required reason, optional attachments and the `document-requests/rejection-attachments` prefix. Step 18 saves them as `rejectionReason` and `rejectionAttachments` (lines 513-517).
- **Returning an overpayment.** **Record excess refund** in the actions menu saves the amount and receipt of what the barangay sent back in `excessRefund`, without changing the status. It works as in [Court reservations](court-reservations.md#other-paths), for any request paid through GCash that isn't Pending or Rejected.
- **From the actions menu.** The ⋯ menu of each row in the table also has **Set status**, even for finished requests, which have no **Set Status** tab. It lists every status but Expired, and Claimed only for a pickup that's Ready for Pickup, since a soft copy is claimed when the resident opens it (step 31). Ready for Pickup and Rejected open their own dialogs, with the same forms. Everything saves through `useSetDocumentRequestStatus`, so step 17 also refuses a change made from an outdated table.
- **Leaving Ready for Pickup, Claimed or Rejected.** `useSaveStatus` deletes that status's attachments from R2 once the status has changed (`replacedFiles` in `useSetDocumentRequestStatus`), through `DELETE /api/r2` ([r2/route.ts:88-110](../../src/app/api/r2/route.ts#L88-L110)), which lets admins delete any key. Residents can delete only their own uploads, and only once no record uses them (`isResidentFileInUse`). Step 18 clears the message. A rejected request can't leave Rejected if its payment reference number was used for another submission since ([document-requests.ts:489-495](../../src/actions/document-requests.ts#L489-L495)).
- **Deleting.** `deleteDocumentRequest` ([document-requests.ts:416-446](../../src/actions/document-requests.ts#L416-L446)) lets the requester delete their own Pending request and admins delete any. Only an admin's delete notifies the requester (`notifyDeletion` skips the person deleting) and is audit logged.
- **Encoding a walk-in.** With **Encode Walk-in**, an admin searches the RBIM for the resident in `EncodeWalkInDialog` ([encode-walk-in-dialog.tsx](../../src/components/walk-in/encode-walk-in-dialog.tsx)), then fills in the same form with `isWalkIn`. That hides the delivery method, makes the files optional and adds the payment method: cash, GCash or paying when it's claimed. `useEncodeWalkIn` uploads the files and calls `encodeDocumentRequest` ([document-requests.ts](../../src/actions/document-requests.ts)), which is admin-only and always saves a pickup. `resolveWalkInAuthor` ([walk-ins.ts](../../src/lib/walk-ins.ts)) reads the person from the RBIM again and returns their verified account's ID, or the ID of a copy saved in `walk_in_residents`, for `requesterId`. `encodedBy` is the admin. For cash, the server saves the official receipt number and works out the amount from the fees. The admin also picks the status (`WalkInStatusFields`, [walk-in-schema.ts](../../src/schemas/walk-in-schema.ts)), in case the request was already handled. It's Pending by default. The action sets what the status needs, such as `readyForPickupAt` or `claimedAt`, and refuses Claimed with paying later. A resident with an account sees and is notified about it, but can't edit or delete it.
