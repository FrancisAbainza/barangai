"use server";

import { auth } from "@clerk/nextjs/server";
import { getAuthRole, requireAdmin, requireSubmitter } from "@/lib/auth";
import { notifyDeletion, notifyExcessRefund, notifyStatusChange } from "@/lib/notify";
import { getUserDisplayInfo, getUserDisplayInfoMap } from "@/lib/clerk-users";
import { getAuditChanges, logAudit } from "@/lib/audit";
import { censorFields } from "@/lib/profanity";
import { isGuardError, requireInBatch } from "@/lib/batch-guard";
import { db } from "@/db/config";
import { courtReservationsTable, type CourtReservation } from "@/db/schema";
import { and, asc, count, desc, eq, inArray, isNull, like, lt, ne, notExists, or, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { MediaItem } from "@/components/file-uploader";
import {
  calculateCourtFee,
  canChangeStatus,
  canRecordExcessRefund,
  FRIDAY_COURT_MESSAGE,
  isFridayCourtReservationDate,
  isBeyondCourtReservationMaxDate,
  isPastCourtReservationStartTime,
  formatReferenceNumber,
  formatReservationDate,
  getReservationRange,
  COURT_CLOSE,
  COURT_LAST_START,
  COURT_OPEN_START,
  COURT_PURPOSE_MAX_LENGTH,
  isReservationOver,
  referenceNumberSearchPattern,
  type CourtTimeRange,
} from "@/lib/pages/court-reservations";
import { parseExcessRefund } from "@/lib/excess-refund";
import type { ExcessRefundFormValues } from "@/schemas/excess-refund-schema";
import { formatDocumentRequestFee } from "@/lib/pages/document-requests";
import { PAYMENT_REFERENCE_NUMBER_USED_ERROR } from "@/lib/payment-receipt";
import { awaitingRefundCondition } from "@/lib/awaiting-refund";
import { findPaymentReferenceUse } from "@/lib/payment-reference-check";
import { checkReceipt, type PaymentCheckResult } from "@/lib/receipt-check";
import { assertOwnUploads } from "@/lib/submission-files";
import { findSubmitterIds, resolveWalkInAuthor, WALK_IN_NOT_FOUND_ERROR } from "@/lib/walk-ins";
import {
  buildReviewQueue,
  CHANGED_WHILE_SAVING_ERROR,
  getChangedSinceSeenError,
  type ReviewQueue,
} from "@/lib/review-queue";
import {
  getWalkInPaymentError,
  getWalkInStatusError,
  walkInPaymentSchema,
  type WalkInPayment,
  type WalkInStatus,
} from "@/schemas/walk-in-schema";
import { REFUND_RECEIPT_REQUIRED_ERROR } from "@/schemas/court-reservation-refund-schema";
import { getBarangaySettings } from "@/actions/settings";

// Time ranges (minutes after midnight) already taken on `date`. A Pending reservation holds its time
// too, because it's already paid for and a refund has to be sent by hand.
export async function getTakenTimeRanges(
  date: string,
  excludeReservationId?: number,
  approvedOnly = false
): Promise<CourtTimeRange[]> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const conditions = [
    eq(courtReservationsTable.date, date),
    inArray(courtReservationsTable.status, approvedOnly ? ["Approved"] : ["Pending", "Approved"]),
  ];
  if (excludeReservationId !== undefined) {
    conditions.push(ne(courtReservationsTable.id, excludeReservationId));
  }

  const reservations = await db
    .select({ startTime: courtReservationsTable.startTime, durationHours: courtReservationsTable.durationHours })
    .from(courtReservationsTable)
    .where(and(...conditions))
    .orderBy(asc(courtReservationsTable.startTime));

  return reservations.map(getReservationRange);
}

// Runs `write` only if no other reservation has the time, and returns "taken" if one does. Two people can
// reserve the same time at once, so the check and the write share a transaction, and the lock makes
// reservations for the same date wait for each other.
async function writeIfTimeIsFree<Write extends BatchItem<"pg">>(
  write: Write,
  reservation: { date: string; startTime: number; durationHours: number },
  { excludeId, approvedOnly = false }: { excludeId?: number; approvedOnly?: boolean } = {}
): Promise<Write["_"]["result"] | "taken"> {
  const { start, end } = getReservationRange(reservation);
  const overlapping = db
    .select({ id: courtReservationsTable.id })
    .from(courtReservationsTable)
    .where(
      and(
        eq(courtReservationsTable.date, reservation.date),
        inArray(courtReservationsTable.status, approvedOnly ? ["Approved"] : ["Pending", "Approved"]),
        excludeId === undefined ? undefined : ne(courtReservationsTable.id, excludeId),
        lt(courtReservationsTable.startTime, end),
        sql`${courtReservationsTable.startTime} + ${courtReservationsTable.durationHours} * 60 > ${start}`
      )
    );

  try {
    const results = await db.batch([
      db.execute(sql`select pg_advisory_xact_lock(hashtext(${`court-reservations:${reservation.date}`}))`),
      requireInBatch(notExists(overlapping)),
      write,
    ]);
    return results[2];
  } catch (error) {
    if (isGuardError(error)) return "taken";
    throw error;
  }
}

const TIME_TAKEN_ERROR = "The selected time overlaps an existing reservation.";

export type CreateCourtReservationInput = {
  date: string;
  purpose: string;
  startTime: number;
  durationHours: number;
  // Empty for admins, who don't pay.
  gcashPayment: Omit<MediaItem, "file">[];
};

// What's wrong with a reservation's details, or null. The form checks the same rules.
function getReservationDetailsError(data: CreateCourtReservationInput): string | null {
  const parsedDate = new Date(`${data.date}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== data.date
  ) {
    return "Invalid reservation date.";
  }

  if (isFridayCourtReservationDate(data.date)) return FRIDAY_COURT_MESSAGE;
  if (isBeyondCourtReservationMaxDate(data.date)) return "Reservations may only be made up to 3 months from today.";

  if (
    !Number.isInteger(data.startTime) ||
    !Number.isInteger(data.durationHours) ||
    data.startTime < COURT_OPEN_START ||
    data.startTime > COURT_LAST_START ||
    data.durationHours < 1 ||
    data.startTime + data.durationHours * 60 > COURT_CLOSE
  ) {
    return "Invalid reservation time. Reservations are available from 8:00 AM to 10:00 PM.";
  }

  if (isPastCourtReservationStartTime(data.date, data.startTime)) return "Start time must be in the future.";

  if (!data.purpose.trim()) return "Please provide the purpose of your reservation.";
  if (data.purpose.length > COURT_PURPOSE_MAX_LENGTH) {
    return `Purpose must be ${COURT_PURPOSE_MAX_LENGTH} characters or less.`;
  }

  return null;
}

// Messages the user should read are returned as `{ error }` instead of thrown, because production
// builds replace a thrown server action error's message with a generic one.
export async function createCourtReservation(data: CreateCourtReservationInput) {
  const { userId, isAdmin } = await requireSubmitter();
  data = censorFields(data, ["purpose"]);

  const detailsError = getReservationDetailsError(data);
  if (detailsError) return { error: detailsError };

  if (!isAdmin && data.gcashPayment.length === 0) return { error: "Upload your GCash payment screenshot." };
  assertOwnUploads(data.gcashPayment, "court-reservations/gcash-payments", userId);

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

  const insertReservation = db
    .insert(courtReservationsTable)
    .values({
      requesterId: userId,
      date: data.date,
      startTime: data.startTime,
      durationHours: data.durationHours,
      purpose: data.purpose,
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
}

// Saves a reservation for a resident who came to the barangay hall, chosen from the RBIM by
// their key (see getPersonKey). They pay like other residents, by GCash or in cash.
export async function encodeCourtReservation(
  personKey: string,
  { walkInPayment, ...data }: CreateCourtReservationInput & { walkInPayment?: WalkInPayment },
  walkInStatus: WalkInStatus<"court-reservation">
) {
  const userId = await requireAdmin();
  const statusError = getWalkInStatusError("court-reservation", walkInStatus);
  if (statusError) return { error: statusError };
  const { status } = walkInStatus;
  data = censorFields(data, ["purpose"]);

  const detailsError = getReservationDetailsError(data);
  if (detailsError) return { error: detailsError };

  const parsedPayment = walkInPaymentSchema.safeParse(walkInPayment);
  if (!parsedPayment.success) return { error: `${parsedPayment.error.issues[0].message}.` };
  const { method, officialReceiptNumber } = parsedPayment.data;
  if (method === "Pay when claiming") return { error: "A reservation has to be paid first." };
  const paymentError = getWalkInPaymentError(parsedPayment.data, data.gcashPayment.length > 0);
  if (paymentError) return { error: `${paymentError.message}.` };

  const gcashPayment = method === "GCash" ? data.gcashPayment : [];
  assertOwnUploads(gcashPayment, "court-reservations/gcash-payments", userId);

  const settings = await getBarangaySettings();
  const totalAmount = calculateCourtFee(
    data.startTime,
    data.durationHours,
    settings.courtDayRate,
    settings.courtNightRate
  );
  const payment = await checkReceipt({
    receipt: gcashPayment[0],
    amountDue: totalAmount,
    gcashNumber: settings.gcashNumber,
    gcashAccountName: settings.gcashAccountName,
  });
  if ("error" in payment) return { error: payment.error };

  const author = await resolveWalkInAuthor(personKey);
  if (!author) return { error: WALK_IN_NOT_FOUND_ERROR };

  const insertReservation = db
    .insert(courtReservationsTable)
    .values({
      requesterId: author.id,
      encodedBy: userId,
      date: data.date,
      startTime: data.startTime,
      durationHours: data.durationHours,
      purpose: data.purpose,
      totalAmount: totalAmount.toString(),
      gcashPayment,
      ...payment,
      ...(method === "Cash" ? { officialReceiptNumber, cashAmount: totalAmount.toString() } : {}),
      status,
      handlerId: status === "Pending" ? null : userId,
    })
    .onConflictDoNothing()
    .returning({ id: courtReservationsTable.id });
  const created = await writeIfTimeIsFree(insertReservation, data);
  if (created === "taken") return { error: TIME_TAKEN_ERROR };
  if (created.length === 0) return { error: PAYMENT_REFERENCE_NUMBER_USED_ERROR };

  await logAudit({
    action: "created",
    entityType: "court-reservation",
    entityId: created[0].id,
    summary: `Encoded ${formatReferenceNumber(created[0].id)} (${formatReservationDate(data.date)}) as ${status} for walk-in resident ${author.name}`,
  });
}

export type UpdateCourtReservationInput = CreateCourtReservationInput;

export async function updateCourtReservation(id: number, data: UpdateCourtReservationInput) {
  const { userId, isAdmin } = await requireSubmitter();
  data = censorFields(data, ["purpose"]);

  const [reservation] = await db
    .select({
      gcashPayment: courtReservationsTable.gcashPayment,
      totalAmount: courtReservationsTable.totalAmount,
      startTime: courtReservationsTable.startTime,
      durationHours: courtReservationsTable.durationHours,
    })
    .from(courtReservationsTable)
    .where(
      and(
        eq(courtReservationsTable.id, id),
        eq(courtReservationsTable.requesterId, userId),
        // Staff recorded the details and payment of an encoded one.
        isNull(courtReservationsTable.encodedBy),
        // Part of the payment was already returned.
        isNull(courtReservationsTable.excessRefund),
        eq(courtReservationsTable.status, "Pending")
      )
    );
  if (!reservation) return { error: "This reservation can no longer be edited." };

  const detailsError = getReservationDetailsError(data);
  if (detailsError) return { error: detailsError };

  if (!isAdmin && data.gcashPayment.length === 0) return { error: "Upload your GCash payment screenshot." };

  assertOwnUploads(data.gcashPayment, "court-reservations/gcash-payments", userId, reservation.gcashPayment);

  const settings = await getBarangaySettings();
  // The same hours keep their amount, even if the rates changed since.
  const areHoursUnchanged =
    data.startTime === reservation.startTime && data.durationHours === reservation.durationHours;
  const totalAmount = areHoursUnchanged
    ? Number(reservation.totalAmount)
    : calculateCourtFee(data.startTime, data.durationHours, settings.courtDayRate, settings.courtNightRate);

  // An edit that keeps the receipt and the amount due keeps the payment as it is.
  const [receipt] = data.gcashPayment;
  const isPaymentUnchanged =
    receipt?.key === reservation.gcashPayment[0]?.key && totalAmount === Number(reservation.totalAmount);
  const payment: PaymentCheckResult = isPaymentUnchanged
    ? {}
    : await checkReceipt({
        receipt,
        amountDue: totalAmount,
        gcashNumber: settings.gcashNumber,
        gcashAccountName: settings.gcashAccountName,
        current: { type: "court-reservation", id },
      });
  if ("error" in payment) return { error: payment.error };

  const updateReservation = db
    .update(courtReservationsTable)
    .set({
      date: data.date,
      purpose: data.purpose,
      startTime: data.startTime,
      durationHours: data.durationHours,
      gcashPayment: data.gcashPayment,
      ...payment,
      totalAmount: totalAmount.toString(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(courtReservationsTable.id, id),
        eq(courtReservationsTable.requesterId, userId),
        // Staff recorded the details and payment of an encoded one.
        isNull(courtReservationsTable.encodedBy),
        // Part of the payment was already returned.
        isNull(courtReservationsTable.excessRefund),
        eq(courtReservationsTable.status, "Pending")
      )
    )
    .returning({ id: courtReservationsTable.id });

  const updated = await writeIfTimeIsFree(updateReservation, data, { excludeId: id });
  if (updated === "taken") return { error: TIME_TAKEN_ERROR };
  if (updated.length === 0) {
    return { error: "This reservation can no longer be edited." };
  }
}

export type CourtReservationWithRequester = CourtReservation & {
  requesterName: string;
  requesterEmail: string;
  handlerName: string | null;
  encoderName: string | null;
};

const MY_COURT_RESERVATIONS_PAGE_SIZE = 10;

export type MyCourtReservationsPage = {
  items: CourtReservationWithRequester[];
  nextOffset: number | null;
};

const COURT_RESERVATIONS_PAGE_SIZE = 20;

export type CourtReservationsPage = {
  items: CourtReservationWithRequester[];
  nextOffset: number | null;
};

async function fetchCourtReservationsPage(
  conditions: Parameters<typeof and>,
  offset: number,
  pageSize: number,
  orderFn: typeof asc | typeof desc = desc
): Promise<CourtReservationsPage> {
  const { isAdmin } = await getAuthRole();
  const reservations = await db
    .select()
    .from(courtReservationsTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(orderFn(courtReservationsTable.createdAt), orderFn(courtReservationsTable.id))
    .limit(pageSize)
    .offset(offset);

  if (reservations.length === 0) return { items: [], nextOffset: null };

  // Requester/handler display info lives in Clerk, not the DB, so batch-fetch and join in memory.
  // Also tolerates a since-deleted Clerk user when every row shares one requester id.
  const uniqueRequesterIds = [...new Set(reservations.map((r) => r.requesterId))];
  const uniqueHandlerIds = [...new Set(reservations.map((r) => r.handlerId).filter((id) => id !== null))];
  const encoderIds = reservations.flatMap((r) => r.encodedBy ?? []);
  const displayMap = await getUserDisplayInfoMap([...uniqueRequesterIds, ...uniqueHandlerIds, ...encoderIds]);

  return {
    items: reservations.map((reservation) => {
      const info = displayMap.get(reservation.requesterId)!;
      const handlerName = reservation.handlerId
        ? displayMap.get(reservation.handlerId)!.fullName
        : null;
      return {
        ...reservation,
        receiptIssues: isAdmin ? reservation.receiptIssues : null,
        requesterName: info.fullName,
        requesterEmail: info.email,
        handlerName,
        encoderName: reservation.encodedBy ? displayMap.get(reservation.encodedBy)!.fullName : null,
      };
    }),
    nextOffset: reservations.length < pageSize ? null : offset + reservations.length,
  };
}

export async function getMyCourtReservations({
  offset = 0,
}: { offset?: number } = {}): Promise<MyCourtReservationsPage> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  return fetchCourtReservationsPage(
    [eq(courtReservationsTable.requesterId, userId)],
    offset,
    MY_COURT_RESERVATIONS_PAGE_SIZE
  );
}

export async function getCourtReservationsByUser(
  userId: string,
  { offset = 0 }: { offset?: number } = {}
): Promise<MyCourtReservationsPage> {
  const { userId: authUserId, isAdmin } = await getAuthRole();
  if (!authUserId) throw new Error("Unauthorized");
  if (authUserId !== userId && !isAdmin) throw new Error("Forbidden");

  return fetchCourtReservationsPage(
    [eq(courtReservationsTable.requesterId, userId)],
    offset,
    MY_COURT_RESERVATIONS_PAGE_SIZE
  );
}

// Backs the `?view=<id>` deep link: the admin page's (e.g. from the home page's Needs Attention
// queue) and the resident page's (from a notification), so residents only get their own.
export async function getCourtReservationById(id: number): Promise<CourtReservationWithRequester | null> {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");

  const conditions = [eq(courtReservationsTable.id, id)];
  if (!isAdmin) conditions.push(eq(courtReservationsTable.requesterId, userId));

  const { items } = await fetchCourtReservationsPage(conditions, 0, 1);
  return items[0] ?? null;
}

export async function getCourtReservations({
  offset = 0,
  search,
  date,
  statuses,
  sortOrder = "newest",
  handledByMe = false,
}: {
  offset?: number;
  search?: string;
  date?: string;
  statuses?: CourtReservation["status"][];
  sortOrder?: "newest" | "oldest";
  handledByMe?: boolean;
} = {}): Promise<CourtReservationsPage> {
  const adminId = await requireAdmin();

  const conditions = [];

  if (handledByMe) {
    conditions.push(eq(courtReservationsTable.handlerId, adminId));
  }

  if (date) {
    conditions.push(eq(courtReservationsTable.date, date));
  }
  if (statuses?.length) {
    conditions.push(inArray(courtReservationsTable.status, statuses));
  }

  const trimmedSearch = search?.trim();
  if (trimmedSearch) {
    // Requesters' names and emails aren't in this table, so filter down to the matched requester IDs.
    // A reference number matches its reservation's id.
    const matchedIds = await findSubmitterIds(trimmedSearch);
    const referencePattern = referenceNumberSearchPattern(trimmedSearch);

    const searchConditions = [];
    if (matchedIds.length > 0) {
      searchConditions.push(inArray(courtReservationsTable.requesterId, matchedIds));
    }
    if (referencePattern !== null) {
      searchConditions.push(like(sql`${courtReservationsTable.id}::text`, referencePattern));
    }
    if (searchConditions.length === 0) return { items: [], nextOffset: null };

    conditions.push(or(...searchConditions));
  }

  const orderFn = sortOrder === "oldest" ? asc : desc;

  return fetchCourtReservationsPage(conditions, offset, COURT_RESERVATIONS_PAGE_SIZE, orderFn);
}

// Backs the admin page's banner and stat cards. The queue has every Pending reservation, the
// earliest reserved date and time first, then the Expired ones to refund. Pending ones that are
// already over come last, since they expire at midnight.
export async function getCourtReservationQueue(seenIds: number[] = []): Promise<ReviewQueue<CourtReservationWithRequester>> {
  await requireAdmin();

  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(courtReservationsTable),
    db
      .select({
        id: courtReservationsTable.id,
        status: courtReservationsTable.status,
        date: courtReservationsTable.date,
        startTime: courtReservationsTable.startTime,
        durationHours: courtReservationsTable.durationHours,
      })
      .from(courtReservationsTable)
      .where(or(eq(courtReservationsTable.status, "Pending"), awaitingRefundCondition))
      .orderBy(courtReservationsTable.date, courtReservationsTable.startTime, courtReservationsTable.id),
  ]);

  const pending = rows.filter((row) => row.status === "Pending");
  const ordered = [
    ...pending.filter((row) => !isReservationOver(row)),
    ...rows.filter((row) => row.status === "Expired"),
    ...pending.filter(isReservationOver),
  ];
  return buildReviewQueue({ total, rows: ordered, seenIds, getById: getCourtReservationById });
}

// Why it was rejected, or the note and receipt of its refund.
export type CourtReservationStatusDetails = {
  message: string;
  attachments?: Omit<MediaItem, "file">[];
};

// Messages the admin should read are returned as `{ error }` instead of thrown (see createCourtReservation).
export async function setCourtReservationStatus(
  id: number,
  status: CourtReservation["status"],
  details?: CourtReservationStatusDetails,
  // The `updatedAt` of the reservation the admin was looking at, to refuse the change if someone else
  // changed it since.
  seenUpdatedAt?: Date
) {
  const handlerId = await requireAdmin();
  details = details && censorFields(details, ["message"]);

  const [reservation] = await db
    .select()
    .from(courtReservationsTable)
    .where(eq(courtReservationsTable.id, id));
  if (!reservation) return { error: "This reservation was deleted, so its status can't be changed." };
  const changedError = getChangedSinceSeenError("reservation", reservation, seenUpdatedAt);
  if (changedError) return { error: changedError };
  if (reservation.status === status) return;
  if (!canChangeStatus(reservation, status)) {
    if (status === "Approved" && isReservationOver(reservation)) {
      return { error: "This reservation's time has already passed, so it can't be approved." };
    }
    return { error: `This reservation can't be changed from ${reservation.status} to ${status}.` };
  }
  if (status === "Refunded" && !details?.attachments?.length) return { error: REFUND_RECEIPT_REQUIRED_ERROR };

  const isTakingTimeBack =
    (status === "Pending" || status === "Approved") &&
    (reservation.status === "Rejected" || reservation.status === "Refunded");

  // A rejected reservation's payment can be used again, so it can't come back once it was.
  if (reservation.status === "Rejected" && reservation.paymentReferenceNumber) {
    const usedBy = await findPaymentReferenceUse(reservation.paymentReferenceNumber, { type: "court-reservation", id });
    if (usedBy) {
      return { error: `This reservation's payment reference number is now used for ${usedBy}, so it has to stay rejected.` };
    }
  }

  const updateStatus = db
    .update(courtReservationsTable)
    .set({
      status,
      handlerId: status === "Pending" ? null : handlerId,
      ...(status === "Rejected"
        ? details
          ? { rejectionReason: details.message, rejectionAttachments: details.attachments ?? [] }
          : {}
        : { rejectionReason: null, rejectionAttachments: [] }),
      refundNote: status === "Refunded" ? details?.message || null : null,
      refundReceipt: status === "Refunded" ? (details?.attachments ?? []) : [],
      updatedAt: new Date(),
    })
    .where(and(eq(courtReservationsTable.id, id), eq(courtReservationsTable.status, reservation.status)))
    .returning({ id: courtReservationsTable.id });
  // Rejecting or refunding gave up the time, so it can't be taken back from a Pending one. A Pending one
  // is compared only with approved ones, so that two that already overlap don't block each other.
  const updated =
    status === "Approved" || isTakingTimeBack
      ? await writeIfTimeIsFree(updateStatus, reservation, { excludeId: id, approvedOnly: !isTakingTimeBack })
      : await updateStatus;
  if (updated === "taken") {
    return {
      error: isTakingTimeBack
        ? `This reservation's time was already taken by another reservation, so it has to stay ${reservation.status.toLowerCase()}.`
        : "This reservation's time overlaps another approved reservation.",
    };
  }
  if (updated.length === 0) return { error: CHANGED_WHILE_SAVING_ERROR };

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

  await logAudit({
    action: "status-changed",
    entityType: "court-reservation",
    entityId: id,
    summary: `Changed ${formatReferenceNumber(id)} (${reservationDate}) from ${reservation.status} to ${status}`,
    changes: details?.message ? [{ label: "Message", from: null, to: details.message }] : [],
  });
}

// Saves that the excess of an overpayment was sent back, or corrects what was saved. The status stays the same.
export async function recordCourtReservationExcessRefund(
  id: number,
  input: ExcessRefundFormValues,
  seenRefundedAt: string | null
) {
  const adminId = await requireAdmin();

  const [existing] = await db.select().from(courtReservationsTable).where(eq(courtReservationsTable.id, id));
  if (!existing) return { error: "This reservation was deleted, so a refund can't be recorded." };
  if (!canRecordExcessRefund(existing)) {
    return { error: `An excess refund can't be recorded for this reservation while it's ${existing.status}.` };
  }

  const parsed = parseExcessRefund(input, {
    saved: existing.excessRefund,
    seenRefundedAt,
    prefix: "court-reservations/refund-receipts",
    adminId,
  });
  if ("error" in parsed) return { error: parsed.error };
  const { excessRefund } = parsed;

  const updated = await db
    .update(courtReservationsTable)
    .set({ excessRefund })
    .where(and(eq(courtReservationsTable.id, id), eq(courtReservationsTable.status, existing.status)))
    .returning({ id: courtReservationsTable.id });
  if (updated.length === 0) return { error: CHANGED_WHILE_SAVING_ERROR };

  const previousAmount = existing.excessRefund && formatDocumentRequestFee(existing.excessRefund.amount);
  const amount = formatDocumentRequestFee(excessRefund.amount);
  // Not for a correction that only changes the receipt or the note.
  if (amount !== previousAmount) {
    await notifyExcessRefund({
      userId: existing.requesterId,
      actorId: adminId,
      type: "court-reservation",
      referenceId: id,
      subject: `court reservation for ${formatReservationDate(existing.date)}`,
      amount,
    });
  }

  await logAudit({
    action: "excess-refunded",
    entityType: "court-reservation",
    entityId: id,
    summary: `${previousAmount ? "Edited" : "Recorded"} the excess refund of ${formatReferenceNumber(id)} (${formatReservationDate(existing.date)})`,
    changes: getAuditChanges(
      { amount: previousAmount, note: existing.excessRefund?.note },
      { amount, note: excessRefund.note },
      { amount: "Amount Returned", note: "Note" }
    ),
  });
}

export async function deleteCourtReservation(id: number) {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");

  const [existing] = await db
    .select()
    .from(courtReservationsTable)
    .where(eq(courtReservationsTable.id, id));
  if (!existing) throw new Error("Court reservation not found");
  if (existing.requesterId !== userId && !isAdmin) throw new Error("Forbidden");
  if (existing.status !== "Pending" && !isAdmin) throw new Error("Only pending reservations can be deleted.");
  if (existing.encodedBy && !isAdmin) throw new Error("Only the barangay can delete a reservation it encoded.");

  await db.delete(courtReservationsTable).where(eq(courtReservationsTable.id, id));
  await notifyDeletion({
    userId: existing.requesterId,
    actorId: userId,
    type: "court-reservation",
    referenceId: id,
    subject: `court reservation for ${formatReservationDate(existing.date)}`,
  });

  if (isAdmin) {
    const requester = await getUserDisplayInfo(existing.requesterId);
    await logAudit({
      action: "deleted",
      entityType: "court-reservation",
      entityId: id,
      summary: `Deleted ${formatReferenceNumber(id)} (${formatReservationDate(existing.date)}, ${existing.status}) requested by ${requester.fullName}`,
    });
  }
}
