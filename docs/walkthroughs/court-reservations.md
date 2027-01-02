# Court reservations, line by line

This traces the code behind court reservations in the order it runs, jumping between files when the code does. It covers a resident reserving the court (the form prices each hour and checks for clashes as they pick, and the server checks both again) and an admin approving the reservation, which checks again for clashes with other approved bookings. A Pending reservation holds its time too, since the resident has already paid.

Line numbers are as of December 29, 2026. If they've shifted, search for the quoted code.

## Reserving the court

The resident is verified. On `/portal/court-reservation`, they tap **Reserve Court**, pick Saturday, November 7, 2026, enter "Basketball practice", start at 4:30 PM for 3 hours, pay through GCash, upload the screenshot and submit. An approved booking from 8:00 to 10:00 PM is already on that day. The rates are the defaults, ₱50 an hour by day and ₱100 by night.

### In the browser

**1.** [resident-court-reservation.tsx:77-80](../../src/components/court-reservation/resident-court-reservation.tsx#L77-L80)

```tsx
<Button
  onClick={() => setIsReserveDialogOpen(true)}
  className="gap-2 bg-white text-primary-deep hover:bg-white/90"
>
```

`setIsReserveDialogOpen` comes from `useDialogParam("court-reservation")` (line 37), so it adds `?dialog=court-reservation` to the URL, and line 175 opens `CourtReservationDialog` with it. A resident who isn't verified never gets here: the portal layout sends them to `/verification` ([layout.tsx:28](../../src/app/portal/layout.tsx#L28)).

**2.** [court-reservation-form.tsx:96-100](../../src/components/court-reservation/forms/court-reservation-form.tsx#L96-L100)

```tsx
} = useForm<CourtReservationFormValues>({
  resolver: zodResolver(getCourtReservationFormSchema(isAdmin)),
  defaultValues: { ...baseDefaults, ...defaultValues },
});
```

The form starts with no date, purpose or start time and 1 hour (`baseDefaults`, lines 68-74), unless the AI assistant's link filled some in ([court-reservation-dialog.tsx:23](../../src/components/court-reservation/dialogs/court-reservation-dialog.tsx#L23)). The schema depends on the role: a resident must upload a payment screenshot, and an admin, who doesn't pay, has none to upload (`isAdmin` from Clerk, line 84).

**3.** [court-reservation-form.tsx:176-180](../../src/components/court-reservation/forms/court-reservation-form.tsx#L176-L180)

```tsx
disabledDays={[
  { before: today },
  { after: maximumDate },
  { dayOfWeek: [5] },
]}
```

The date picker won't pick a day before today, more than 3 months ahead, or a Friday. Picking Saturday stores it as `"2026-11-07"` ([date-picker.tsx:48](../../src/components/date-picker.tsx#L48), using `toDateValue` from [utils.ts:10-13](../../src/lib/utils.ts#L10-L13)), the browser's own calendar day rather than UTC.

**4.** [court-reservation-form.tsx:107-115](../../src/components/court-reservation/forms/court-reservation-form.tsx#L107-L115)

```tsx
const {
  data: takenRanges = [],
  isLoading: isAvailabilityLoading,
  isSuccess: isAvailabilityLoaded,
} = useQuery({
  queryKey: ["court-reservation-taken-ranges", date, reservationId],
  queryFn: () => getTakenTimeRanges(date, reservationId),
  enabled: !!date,
});
```

Once there's a date, fetches the times already taken that day. `reservationId` is set only when editing a reservation, so its own time doesn't count as taken. On the server, `getTakenTimeRanges`:

- [court-reservations.ts:54-55](../../src/actions/court-reservations.ts#L54-L55) stops a signed-out caller.
- [court-reservations.ts:57-63](../../src/actions/court-reservations.ts#L57-L63) `inArray(courtReservationsTable.status, approvedOnly ? ["Approved"] : ["Pending", "Approved"])` **Pending** and **Approved** reservations both take a time, so two residents can't pay for the same slot. Rejected ones don't. Only step 23 passes `approvedOnly`.
- [court-reservations.ts:65-71](../../src/actions/court-reservations.ts#L65-L71) loads their start times and durations and turns each into a `{ start, end }` range in minutes after midnight (`getReservationRange`, [lib/pages/court-reservations.ts:118-123](../../src/lib/pages/court-reservations.ts#L118-L123)). The 8:00 to 10:00 PM booking is `{ start: 1200, end: 1320 }`.

Lines 188-197 then show that day's hours under the date, with the booked times in red (`CourtAvailabilityGraph`), and "Already booked on this date: 8:00 PM - 10:00 PM".

**5.** [court-reservation-form.tsx:117-124](../../src/components/court-reservation/forms/court-reservation-form.tsx#L117-L124)

```tsx
const { data: settings } = useQuery({
  queryKey: ["barangay-settings"],
  queryFn: () => getBarangaySettings(),
});
const gcashNumber = settings?.gcashNumber ?? DEFAULT_GCASH_NUMBER;
const gcashAccountName = settings?.gcashAccountName ?? DEFAULT_GCASH_ACCOUNT_NAME;
const dayRate = settings?.courtDayRate ?? DEFAULT_COURT_DAY_RATE;
const nightRate = settings?.courtNightRate ?? DEFAULT_COURT_NIGHT_RATE;
```

Loads the rates and GCash account from Barangay Settings, falling back to the defaults until they arrive.

**6.** [court-reservation-form.tsx:102-105](../../src/components/court-reservation/forms/court-reservation-form.tsx#L102-L105)

```tsx
const date = watch("date");
const startTimeInput = watch("startTime");
const durationHours = watch("durationHours");
const startTime = parseTimeInput(startTimeInput);
```

The resident picks 4:30 PM and 3 hours. The form re-renders on every change, and everything below is worked out again. The `TimePicker` gives `"16:30"`, which `parseTimeInput` ([lib/pages/court-reservations.ts:183-190](../../src/lib/pages/court-reservations.ts#L183-L190)) turns into 990 minutes after midnight.

**7.** [court-reservation-form.tsx:126-129](../../src/components/court-reservation/forms/court-reservation-form.tsx#L126-L129)

```tsx
const durationOptions = Array.from(
  { length: startTime === null ? 14 : maxDurationHours(startTime) },
  (_, i) => i + 1
);
```

The court is open from 8:00 AM to 10:00 PM, and a reservation must end by then. `maxDurationHours` ([lib/pages/court-reservations.ts:129-131](../../src/lib/pages/court-reservations.ts#L129-L131)) gives the whole hours left after the start, 5 for 4:30 PM, so the duration list stops at 5 hours.

**8.** [court-reservation-form.tsx:130-136](../../src/components/court-reservation/forms/court-reservation-form.tsx#L130-L136)

```tsx
const selectedRange =
  startTime !== null && startTime >= COURT_OPEN_START && startTime + durationHours * 60 <= COURT_CLOSE
    ? { start: startTime, end: startTime + durationHours * 60 }
    : null;
const charges = selectedRange
  ? getCourtHourCharges(selectedRange.start, durationHours, dayRate, nightRate)
  : [];
const totalAmount = charges.reduce((sum, charge) => sum + charge.rate, 0);
```

The picked range is `{ start: 990, end: 1170 }`, 4:30 to 7:30 PM. `getCourtHourCharges` bills each hour on its own:

[lib/pages/court-reservations.ts:145-150](../../src/lib/pages/court-reservations.ts#L145-L150)

```ts
return Array.from({ length: durationHours }, (_, i) => {
  const start = startTime + i * 60;
  const end = start + 60;
  const isDayRate = start >= COURT_DAY_START && end <= COURT_DAY_END;
  return { start, end, isDayRate, rate: isDayRate ? dayRate : nightRate };
});
```

An hour gets the day rate only if all of it is between 8:00 AM and 6:00 PM (`COURT_DAY_START` and `COURT_DAY_END`, [lib/pages/court-reservations.ts:31-32](../../src/lib/pages/court-reservations.ts#L31-L32)):

| Hour | Day rate? | Charge |
|---|---|---|
| 4:30 - 5:30 PM | Yes | ₱50 |
| 5:30 - 6:30 PM | No, it crosses 6:00 PM | ₱100 |
| 6:30 - 7:30 PM | No | ₱100 |

`totalAmount` is ₱250. Lines 300-310 list the hours and lines 312-315 the total, and line 324 tells the resident to send ₱250 to the GCash number.

**9.** [court-reservation-form.tsx:147-149](../../src/components/court-reservation/forms/court-reservation-form.tsx#L147-L149)

```tsx
const conflict = selectedRange
  ? takenRanges.find((taken) => rangesOverlap(selectedRange, taken))
  : undefined;
```

`rangesOverlap` ([lib/pages/court-reservations.ts:125-127](../../src/lib/pages/court-reservations.ts#L125-L127)) is `a.start < b.end && b.start < a.end`. 4:30 to 7:30 PM ends before 8:00 PM, so there's no conflict. Ranges that only touch don't overlap, so 6:00 to 8:00 PM would also be free. A conflict would show in red right away (lines 285-289).

**10.** [court-reservation-form.tsx:321-334](../../src/components/court-reservation/forms/court-reservation-form.tsx#L321-L334)

```tsx
<FileUploadField
  label="GCash Payment"
  // …
  files={field.value}
  onFilesChange={(files) => {
    field.onChange(files);
    receipt.readAddedReceipt(files);
  }}
  error={receipt.error ?? fieldState.error}
  maxFiles={1}
  accept={["images"]}
/>
```

The resident adds the GCash screenshot, which stays in the browser until submit, like a document request's receipt ([Document requests](document-requests.md), step 6). The AI reads it, and the field asks for another receipt if the amount is less than the total. Admins don't see this field.

**11.** [court-reservation-form.tsx:163](../../src/components/court-reservation/forms/court-reservation-form.tsx#L163)

```tsx
<form onSubmit={handleSubmit(submit)}>
```

**Reserve Court** checks the values against the schema first:

- [court-reservation-schema.ts:20-31](../../src/schemas/court-reservation-schema.ts#L20-L31) A date, a purpose, a valid start time and at least 1 hour.
- [court-reservation-schema.ts:33-38](../../src/schemas/court-reservation-schema.ts#L33-L38) Exactly 1 payment screenshot, for residents.
- [court-reservation-schema.ts:40-68](../../src/schemas/court-reservation-schema.ts#L40-L68) It isn't on a Friday or more than 3 months ahead, hasn't started yet, starts from 8:00 AM to 9:00 PM, and ends by 10:00 PM.

**12.** [court-reservation-form.tsx:151-160](../../src/components/court-reservation/forms/court-reservation-form.tsx#L151-L160)

```tsx
async function submit(values: CourtReservationFormValues) {
  if (conflict) {
    setError("startTime", {
      message: `This overlaps an existing reservation (${formatTimeRange(conflict)}).`,
    });
    return;
  }
  if (receipt.error) return;
  await onSubmit(values);
}
```

A conflict or a receipt that can't be accepted stops the submit here. There's neither, so it calls `onSubmit`, the dialog's `submitReservation`.

**13.** [court-reservation-dialog.tsx:27-33](../../src/components/court-reservation/dialogs/court-reservation-dialog.tsx#L27-L33)

```tsx
const gcashPayment = await Promise.all(
  data.gcashPayment.map(async (item) => {
    if (!item.file) return item;
    const key = await uploadFile(item.file, "court-reservations/gcash-payments");
    return { ...item, key, file: undefined };
  })
);
```

Uploads the screenshot under `court-reservations/gcash-payments`. How `uploadFile` works is in [Document requests](document-requests.md), step 8.

**14.** [court-reservation-dialog.tsx:35-43](../../src/components/court-reservation/dialogs/court-reservation-dialog.tsx#L35-L43)

```tsx
const result = await createCourtReservation({
  date: data.date,
  purpose: data.purpose,
  // The schema already validated the "HH:MM" format.
  startTime: parseTimeInput(data.startTime)!,
  durationHours: data.durationHours,
  gcashPayment,
});
if (result?.error) throw new Error(result.error);
```

Sends the start as minutes (990). The fee isn't sent: the server works it out itself. The action returns `{ error }` for problems the resident should read, since a production build would replace the message of a thrown error with a generic one (the comment at [court-reservations.ts:155-156](../../src/actions/court-reservations.ts#L155-L156)). Line 43 throws it here in the browser, where the message survives, and step 19 shows it.

### On the server

**15.** [court-reservations.ts:158](../../src/actions/court-reservations.ts#L158)

```ts
const { userId, isAdmin } = await requireSubmitter();
```

Stops a signed-out caller, or a resident whose name and email no longer match the RBIM ([auth.ts:47-75](../../src/lib/auth.ts#L47-L75)). Admins are let through. The next line masks swear words in the purpose with `censorFields` ([profanity.ts](../../src/lib/profanity.ts)).

**16.** [court-reservations.ts:161-162](../../src/actions/court-reservations.ts#L161-L162)

```ts
const detailsError = getReservationDetailsError(data);
if (detailsError) return { error: detailsError };
```

Checks the details again, since anyone can call a server action without the form. `getReservationDetailsError` ([court-reservations.ts:121-152](../../src/actions/court-reservations.ts#L121-L152)) refuses an impossible date, a Friday, a date more than 3 months ahead, a time outside 8:00 AM to 10:00 PM, a start that has passed, and a purpose that's blank or longer than its column. Editing a reservation uses it too. Line 163 then refuses a resident's reservation without a receipt, and line 164 a receipt that isn't their own upload.

**17.** [court-reservations.ts:167-181](../../src/actions/court-reservations.ts#L167-L181)

```ts
const settings = await getBarangaySettings();
const totalAmount = calculateCourtFee(
  data.startTime,
  data.durationHours,
  settings.courtDayRate,
  settings.courtNightRate
);

const payment = await checkReceipt({
  receipt: data.gcashPayment[0],
  amountDue: totalAmount,
  gcashNumber: settings.gcashNumber,
  gcashAccountName: settings.gcashAccountName,
});
if ("error" in payment) return { error: payment.error };
```

Works out the fee from the current rates with `calculateCourtFee`, which adds up the same hour-by-hour charges as step 8. Then `checkReceipt` has the AI read the resident's receipt, and refuses it if it's for less than that, was sent to another number or was already used, as it does for a document request ([Document requests](document-requests.md), step 11).

**18.** [court-reservations.ts:183-202](../../src/actions/court-reservations.ts#L183-L202)

```ts
const insertReservation = db
  .insert(courtReservationsTable)
  .values({
    requesterId: userId,
    // …date, startTime, durationHours, purpose
    totalAmount: totalAmount.toString(),
    gcashPayment: data.gcashPayment,
    ...payment,
    // Reservations created from the admin panel skip the approval queue since an admin is the one creating them.
    ...(isAdmin ? { status: "Approved" as const, handlerId: userId } : {}),
  })
  // Another reservation used the same receipt after the check above.
  .onConflictDoNothing()
  .returning({ id: courtReservationsTable.id });
const created = await writeIfTimeIsFree(insertReservation, data);
if (created === "taken") return { error: TIME_TAKEN_ERROR };
if (created.length === 0) return { error: PAYMENT_REFERENCE_NUMBER_USED_ERROR };
```

Someone may have reserved that time since the form loaded, or be reserving it right now. `writeIfTimeIsFree` ([court-reservations.ts:77-113](../../src/actions/court-reservations.ts#L77-L113)) sends three statements as one transaction: a lock that makes reservations for the same date wait for each other, a check that no Pending or Approved reservation overlaps, and the insert. An overlap fails the check on purpose (`requireInBatch`, [batch-guard.ts](../../src/lib/batch-guard.ts)), which undoes the transaction, so of two people reserving the same time at once, only one gets it. Otherwise it saves ₱250 with the reservation, and a later change to the rates doesn't change it. The resident's reservation starts as Pending ([schema.ts:383](../../src/db/schema.ts#L383)). An admin's is Approved straight away, with them as its handler. Creating one sends no notification and isn't audit logged.

### Back in the browser

**19.** [court-reservation-dialog.tsx:45-57](../../src/components/court-reservation/dialogs/court-reservation-dialog.tsx#L45-L57)

```tsx
onSuccess: () => {
  queryClient.invalidateQueries({ queryKey: ["court-reservations"] });
  queryClient.invalidateQueries({ queryKey: ["court-reservation-taken-ranges"] });
  toast.success("Reservation submitted successfully.");
  onOpenChange(false);
},
onError: (error) => {
  // Someone else may have just taken the time.
  queryClient.invalidateQueries({ queryKey: ["court-reservation-taken-ranges"] });
  toast.error(
    error instanceof Error ? error.message : "Failed to submit reservation. Please try again."
  );
},
```

**My Reservations** fetches again and shows the reservation as Pending, and the dialog closes. The taken times are fetched again too, since the new reservation holds its slot. If step 16, 17 or 18 returned an error, it's the toast's message, and the form stays open with the taken times fetched again, in case someone else just took the slot.

## Approving it

An admin opens `/portal/court-reservation` and clicks **Review next** in the banner until this reservation opens. They check the screenshot against the ₱250 in **Reservation Info**, then set it to **Approved** in the **Set Status** tab.

### In the browser

**20.** [admin-court-reservation.tsx:137-142](../../src/components/court-reservation/admin-court-reservation.tsx#L137-L142)

```tsx
const { queue, bannerProps, dialogProps } = useReviewQueue({
  domain: "court-reservations",
  loadQueue: getCourtReservationQueue,
  viewId,
  setViewId,
});
```

Runs the banner, the dialog it opens and the prompt for the next reservation. All four admin pages share this hook, and [Document requests](document-requests.md#marking-it-processing), steps 13-14, follows it line by line. Only the order differs: `getCourtReservationQueue` ([court-reservations.ts:451-476](../../src/actions/court-reservations.ts#L451-L476)) gets every Pending reservation, the earliest reserved date and time first, so the ones about to happen are reviewed before the rest. After those come the Expired ones that were paid (`awaitingRefundCondition`), and last the Pending ones that are already over (`isReservationOver`), which expire at midnight.

**21.** [set-court-reservation-status.tsx:24-41](../../src/components/court-reservation/set-court-reservation-status.tsx#L24-L41)

```tsx
<StatusConfirmation
  description="Confirms the reservation. Check the payment receipt in Reservation Info first."
  submitLabel="Approve Reservation"
  icon={CalendarCheck}
  onSubmit={() => saveStatus({ status: "Approved" })}
  isSaving={isSaving}
  secondaryButton={skipButton}
/>
```

Admins get the **Set Status** tab while the reservation is Pending, or Expired and waiting for its refund (`canSetStatus`, [view-court-reservation-dialog.tsx:84](../../src/components/court-reservation/dialogs/view-court-reservation-dialog.tsx#L84)). It offers the statuses `canChangeStatus` allows. Approved needs no details, so it only shows this button. `saveStatus` comes from `useSetCourtReservationStatus` ([use-set-court-reservation-status.ts:8-23](../../src/hooks/use-set-court-reservation-status.ts#L8-L23)), which calls the server action through the shared `useSaveStatus` ([use-save-status.ts:41-56](../../src/hooks/use-save-status.ts#L41-L56)). It sends the `updatedAt` of the reservation that the admin is looking at, and turns an `{ error }` the action returns into a thrown error, as in step 14.

### On the server

**22.** [court-reservations.ts:493-503](../../src/actions/court-reservations.ts#L493-L503)

```ts
const handlerId = await requireAdmin();

const [reservation] = await db
  .select()
  .from(courtReservationsTable)
  .where(eq(courtReservationsTable.id, id));
if (!reservation) return { error: "This reservation was deleted, so its status can't be changed." };
const changedError = getChangedSinceSeenError("reservation", reservation, seenUpdatedAt);
if (changedError) return { error: changedError };
if (reservation.status === status) return;
```

Throws unless the caller is an admin, and loads the reservation as it is before the change. If the resident edited it or another admin handled it while the dialog was open, `updatedAt` is different, so nothing is saved and the admin is told which of the two happened ([review-queue.ts:44-53](../../src/lib/review-queue.ts#L44-L53)).

**23.** [court-reservations.ts:512-514](../../src/actions/court-reservations.ts#L512-L514)

```ts
const isTakingTimeBack =
  (status === "Pending" || status === "Approved") &&
  (reservation.status === "Rejected" || reservation.status === "Refunded");
```

Decides which reservations step 24 compares this one with. Just before this, `canChangeStatus` refuses any change that isn't allowed, such as approving one whose time has already passed ([lines 504-510](../../src/actions/court-reservations.ts#L504-L510)). An approval is compared with the other approved reservations. Pending ones aren't, so two that already overlap don't block each other, and the admin can approve one and reject the other.

A rejected or refunded reservation gave up its time, so setting it back to Pending or Approved is compared with Pending reservations too, and refused if someone has reserved the slot since.

A rejected reservation is also refused here if its payment reference number was used for another submission since ([court-reservations.ts:516-522](../../src/actions/court-reservations.ts#L516-L522)).

**24.** [court-reservations.ts:524-553](../../src/actions/court-reservations.ts#L524-L553)

```ts
const updateStatus = db
  .update(courtReservationsTable)
  .set({
    status,
    handlerId: status === "Pending" ? null : handlerId,
    ...(status === "Rejected"
      ? // …the reason and attachments
      : { rejectionReason: null, rejectionAttachments: [] }),
    refundNote: status === "Refunded" ? details?.message || null : null,
    refundReceipt: status === "Refunded" ? (details?.attachments ?? []) : [],
    updatedAt: new Date(),
  })
  .where(and(eq(courtReservationsTable.id, id), eq(courtReservationsTable.status, reservation.status)))
  .returning({ id: courtReservationsTable.id });
const updated =
  status === "Approved" || isTakingTimeBack
    ? await writeIfTimeIsFree(updateStatus, reservation, { excludeId: id, approvedOnly: !isTakingTimeBack })
    : await updateStatus;
// …returns an error if the time was taken
if (updated.length === 0) return { error: CHANGED_WHILE_SAVING_ERROR };
```

Saves Approved with the admin as its handler, and clears any rejection or refund. An approval goes through `writeIfTimeIsFree` as in step 18, with `excludeId` leaving this reservation out. Nothing else is approved for 4:30 to 7:30 PM, so it's saved. If another admin changed the status since step 22, it matches no row, so nothing is saved.

**25.** [court-reservations.ts:555-568](../../src/actions/court-reservations.ts#L555-L568)

```ts
const reservationDate = new Date(`${reservation.date}T00:00:00`).toLocaleDateString("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
await notifyStatusChange({
  userId: reservation.requesterId,
  actorId: handlerId,
  type: "court-reservation",
  referenceId: id,
  subject: `court reservation for ${reservationDate}`,
  previousStatus: reservation.status,
  status,
});
```

Formats the date as "Nov 7, 2026" and notifies the resident: "Your court reservation for Nov 7, 2026 is now Approved.", linking to `/portal/court-reservation?view=<id>`. From here it's the same code as a complaint's status change, line by line in [Phone notifications](phone-notifications.md#sending-a-status-change) (steps 6-20).

**26.** [court-reservations.ts:570-576](../../src/actions/court-reservations.ts#L570-L576)

```ts
await logAudit({
  action: "status-changed",
  entityType: "court-reservation",
  entityId: id,
  summary: `Changed ${formatReferenceNumber(id)} (${reservationDate}) from ${reservation.status} to ${status}`,
  changes: details?.message ? [{ label: "Message", from: null, to: details.message }] : [],
});
```

Records "Changed CR-7 (Nov 7, 2026) from Pending to Approved" on the Audit Logs page ([audit.ts:112-137](../../src/lib/audit.ts#L112-L137)).

### Back in the browser

**27.** [use-save-status.ts:57-66](../../src/hooks/use-save-status.ts#L57-L66)

```ts
onSuccess: (_data, { status }) => {
  toast.success(successMessage(status));
},
// …
onSettled: () => {
  for (const key of queryKeys) queryClient.invalidateQueries({ queryKey: [key] });
},
```

The toast says "Reservation approved." and the dialog closes. Since the reservation was opened from the banner, `NextSubmissionDialog` asks whether to go on with the next one.

`queryKeys` has both `court-reservations` and `court-reservation-taken-ranges`, so the table and the banner load again, and so does this browser's list of taken times. A resident who picks November 7 after this sees "Already booked on this date: 4:30 PM - 7:30 PM, 8:00 PM - 10:00 PM", and step 9 flags any overlap with it. If step 23 returned an error, the toast shows "This reservation's time overlaps another approved reservation." and the dialog stays open.

## Other paths

- **Rejecting.** In the **Set Status** tab, Rejected shows a form for a reason and up to 5 attachments. `useSaveStatus` uploads them under `court-reservations/rejection-attachments`, and step 24 saves them ([lines 529-533](../../src/actions/court-reservations.ts#L529-L533)). Steps 25-26 notify and log with the reason.
- **Editing.** `updateCourtReservation` lets a resident change their own Pending reservation, with the same checks. If the start time and duration stay the same, so does the amount, even if the rates changed since, and the form shows that saved amount (`savedAmount`).
- **Expiring.** Each midnight in the Philippines, a Vercel cron calls [expire-court-reservations/route.ts](../../src/app/api/cron/expire-court-reservations/route.ts), which sets every Pending reservation from before today to Expired in one update. It takes all of them, not only yesterday's, since Vercel can skip a run. `returning` gives it only the rows it changed, so a repeated run notifies nobody twice. `notifyStatusChange` gets no `actorId`, because no user made the change.
- **Refunding.** An Expired reservation with a payment (`isAwaitingRefund`) stays in the banner's queue. The admin sends the money outside the portal, then chooses Refunded in the **Set Status** tab and uploads the receipt, with a note if needed. `useSaveStatus` uploads it under `court-reservations/refund-receipts`, and the action refuses Refunded without one. The payment still counts as used, so its receipt can't pay for something else. Any other paid reservation can be refunded too, such as an Approved one whose time the barangay needs for an event, which frees its time. Setting it back to Pending or Approved, while its time hasn't passed, undoes the refund and deletes the receipt. On an Expired one, Rejected is for a payment that isn't owed back, such as a fake receipt.
- **Returning an overpayment.** If a resident paid more than the amount due, the reservation stays Approved. The admin sends the excess back outside the portal, then picks **Record excess refund** in the actions menu. `recordCourtReservationExcessRefund` saves the amount, receipt, note and date in `excessRefund`, notifies the resident and logs it. It can be edited afterwards, and `seenRefundedAt` stops two admins from recording one over the other. Only Approved reservations paid through GCash have it (`canRecordExcessRefund`). If one goes back to Pending, the resident can't edit it anymore, since part of the payment was returned.
- **From the actions menu.** The ⋯ menu of each row also has **Set status**, even for reservations that aren't Pending, which have no **Set Status** tab. Rejected opens `RejectCourtReservationDialog`, with the same form and hook. Refunded opens `RefundCourtReservationDialog` the same way, and the statuses `canChangeStatus` refuses are disabled. Expired isn't listed, since only the cron job sets it. The other statuses save through the same hook right away, so an outdated table can't overwrite another admin's change. When that leaves Rejected, the hook deletes the rejection's attachments from R2 (`replacedFiles`), but only after the server accepted the change.
- **Checking availability.** The form's timeline (step 4) is where users see it. The AI assistant's `checkCourtAvailability` reads the same `getTakenTimeRanges` and uses `getFreeRanges` ([lib/pages/court-reservations.ts:197](../../src/lib/pages/court-reservations.ts#L197)) to show the free stretches around the Pending and Approved bookings. It leaves out gaps shorter than an hour and, for today, the times that have already passed.
- **An admin reserving.** The court is free for admins, so the form shows no rates, amount due or payment field, and step 18 saves the reservation as Approved. It doesn't notify anyone, and there's no review step.
- **Encoding a walk-in.** With **Encode Walk-in**, an admin searches the RBIM for the resident in `EncodeWalkInDialog` ([encode-walk-in-dialog.tsx](../../src/components/walk-in/encode-walk-in-dialog.tsx)), then fills in the same form with `isWalkIn`, which shows the rates and asks for cash or GCash. `encodeCourtReservation` saves it as Approved, or Pending if the admin picks that, with the same check for overlapping times. Who it belongs to works as in [Document requests](document-requests.md#other-paths). `isPaid` ([lib/pages/court-reservations.ts](../../src/lib/pages/court-reservations.ts)) counts an official receipt number as a payment, so a cash reservation is in the revenue and can be refunded, with a photo of the signed refund slip as the receipt.
