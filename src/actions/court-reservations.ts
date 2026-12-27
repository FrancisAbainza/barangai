"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { getAuthRole, requireAdmin, requireSubmitter } from "@/lib/auth";
import { notifyDeletion, notifyStatusChange } from "@/lib/notify";
import { getUserDisplayInfo, getUserDisplayInfoMap } from "@/lib/clerk-users";
import { logAudit } from "@/lib/audit";
import { db } from "@/db/config";
import { courtReservationsTable, type CourtReservation } from "@/db/schema";
import { and, asc, count, desc, eq, inArray, like, ne, or, sql } from "drizzle-orm";
import type { MediaItem } from "@/components/file-uploader";
import {
  calculateCourtFee,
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
  rangesOverlap,
  referenceNumberSearchPattern,
  type CourtTimeRange,
} from "@/lib/pages/court-reservations";
import { PAYMENT_REFERENCE_NUMBER_USED_ERROR } from "@/lib/payment-receipt";
import { findPaymentReferenceUse } from "@/lib/payment-reference-check";
import { checkReceipt, type PaymentCheckResult } from "@/lib/receipt-check";
import { getBarangaySettings } from "@/actions/settings";

// Time ranges (minutes after midnight) already taken on `date`. A Pending reservation holds its time
// too, because it's already paid for and the portal doesn't process refunds.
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

  if (isFridayCourtReservationDate(data.date)) return "Court reservations are not available on Fridays.";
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

  const detailsError = getReservationDetailsError(data);
  if (detailsError) return { error: detailsError };

  if (!isAdmin && data.gcashPayment.length === 0) return { error: "Upload your GCash payment screenshot." };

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

  // Checked last, because someone else can take the time while the receipt is being read.
  const range = getReservationRange(data);
  const takenRanges = await getTakenTimeRanges(data.date);
  if (takenRanges.some((taken) => rangesOverlap(range, taken))) {
    return { error: "The selected time overlaps an existing reservation." };
  }

  const [created] = await db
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
  if (!created) return { error: PAYMENT_REFERENCE_NUMBER_USED_ERROR };
}

export type UpdateCourtReservationInput = CreateCourtReservationInput;

export async function updateCourtReservation(id: number, data: UpdateCourtReservationInput) {
  const { userId, isAdmin } = await requireSubmitter();

  const [reservation] = await db
    .select({ gcashPayment: courtReservationsTable.gcashPayment, totalAmount: courtReservationsTable.totalAmount })
    .from(courtReservationsTable)
    .where(
      and(
        eq(courtReservationsTable.id, id),
        eq(courtReservationsTable.requesterId, userId),
        eq(courtReservationsTable.status, "Pending")
      )
    );
  if (!reservation) return { error: "This reservation can no longer be edited." };

  const detailsError = getReservationDetailsError(data);
  if (detailsError) return { error: detailsError };

  if (!isAdmin && data.gcashPayment.length === 0) return { error: "Upload your GCash payment screenshot." };

  const settings = await getBarangaySettings();
  const totalAmount = calculateCourtFee(
    data.startTime,
    data.durationHours,
    settings.courtDayRate,
    settings.courtNightRate
  );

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

  // Checked last, as in createCourtReservation.
  const range = getReservationRange(data);
  const takenRanges = await getTakenTimeRanges(data.date, id);
  if (takenRanges.some((taken) => rangesOverlap(range, taken))) {
    return { error: "The selected time overlaps an existing reservation." };
  }

  const [updatedReservation] = await db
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
        eq(courtReservationsTable.status, "Pending")
      )
    )
    .returning({ id: courtReservationsTable.id });

  if (!updatedReservation) {
    return { error: "This reservation can no longer be edited." };
  }
}

export type CourtReservationWithRequester = CourtReservation & {
  requesterName: string;
  requesterEmail: string;
  handlerName: string | null;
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
  const displayMap = await getUserDisplayInfoMap([...uniqueRequesterIds, ...uniqueHandlerIds]);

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

  const client = await clerkClient();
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
    // Requester name/email lives in Clerk, not the DB, so match it there and filter
    // the DB query down to the matched requester IDs. A reference number matches its reservation's id.
    const { data: matchedUsers } = await client.users.getUserList({ query: trimmedSearch, limit: 100 });
    const referencePattern = referenceNumberSearchPattern(trimmedSearch);

    const searchConditions = [];
    if (matchedUsers.length > 0) {
      searchConditions.push(
        inArray(
          courtReservationsTable.requesterId,
          matchedUsers.map((u) => u.id)
        )
      );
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

export type CourtReservationStats = {
  total: number;
  pending: number;
};

export async function getCourtReservationStats(): Promise<CourtReservationStats> {
  await requireAdmin();

  const [totalResult, pendingResult] = await Promise.all([
    db.select({ count: count() }).from(courtReservationsTable),
    db
      .select({ count: count() })
      .from(courtReservationsTable)
      .where(eq(courtReservationsTable.status, "Pending")),
  ]);

  return {
    total: totalResult[0]?.count ?? 0,
    pending: pendingResult[0]?.count ?? 0,
  };
}

export type CourtReservationRejectionDetails = {
  reason: string;
  attachments?: Omit<MediaItem, "file">[];
};

export async function setCourtReservationStatus(
  id: number,
  status: CourtReservation["status"],
  details?: CourtReservationRejectionDetails
) {
  const handlerId = await requireAdmin();

  const [reservation] = await db
    .select()
    .from(courtReservationsTable)
    .where(eq(courtReservationsTable.id, id));
  if (!reservation) throw new Error("Court reservation not found");

  const isLeavingRejected = reservation.status === "Rejected" && status !== "Rejected";
  if (status === "Approved" || isLeavingRejected) {
    const range = getReservationRange(reservation);
    // Rejecting gave up the time, so a rejected reservation can't take it back from a Pending one. A
    // Pending one is compared only with approved ones, so that two that already overlap don't block
    // each other.
    const takenRanges = await getTakenTimeRanges(reservation.date, id, !isLeavingRejected);
    if (takenRanges.some((taken) => rangesOverlap(range, taken))) {
      // Returned, not thrown, so the message survives production builds (see createCourtReservation).
      return {
        error: isLeavingRejected
          ? "This reservation's time was already taken by another reservation, so it has to stay rejected."
          : "This reservation's time overlaps another approved reservation.",
      };
    }
  }

  // A rejected reservation's payment can be used again, so it can't come back once it was.
  if (isLeavingRejected && reservation.paymentReferenceNumber) {
    const usedBy = await findPaymentReferenceUse(reservation.paymentReferenceNumber, { type: "court-reservation", id });
    if (usedBy) {
      return { error: `This reservation's payment reference number is now used for ${usedBy}, so it has to stay rejected.` };
    }
  }

  await db
    .update(courtReservationsTable)
    .set({
      status,
      handlerId: status === "Pending" ? null : handlerId,
      ...(status === "Rejected"
        ? details
          ? { rejectionReason: details.reason, rejectionAttachments: details.attachments ?? [] }
          : {}
        : { rejectionReason: null, rejectionAttachments: [] }),
      updatedAt: new Date(),
    })
    .where(eq(courtReservationsTable.id, id));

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
    changes: details ? [{ label: "Message", from: null, to: details.reason }] : [],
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
