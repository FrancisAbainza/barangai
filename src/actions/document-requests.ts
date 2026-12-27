"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { getAuthRole, requireAdmin, requireSubmitter } from "@/lib/auth";
import { getUserDisplayInfo, getUserDisplayInfoMap } from "@/lib/clerk-users";
import { db } from "@/db/config";
import { documentRequestsTable, type DocumentRequest } from "@/db/schema";
import { and, asc, count, desc, eq, gte, inArray, like, lte, or, sql } from "drizzle-orm";
import { notifyDeletion, notifyStatusChange } from "@/lib/notify";
import { logAudit } from "@/lib/audit";
import {
  formatReferenceNumber,
  ONLINE_SOFT_COPY_DELIVERY_METHOD,
  PICKUP_DELIVERY_METHOD,
  referenceNumberSearchPattern,
} from "@/lib/pages/document-requests";
import { PAYMENT_REFERENCE_NUMBER_USED_ERROR } from "@/lib/payment-receipt";
import { findPaymentReferenceUse } from "@/lib/payment-reference-check";
import { checkReceipt, type PaymentCheckResult } from "@/lib/receipt-check";
import { getPhilippineTime } from "@/lib/utils";
import { getBarangaySettings } from "@/actions/settings";
import type { MediaItem } from "@/components/file-uploader";
import {
  isBusinessClearancePurpose,
  isPaidClearancePurpose,
} from "@/schemas/clearance-document-request-schema";

export type CreateDocumentRequestInput = {
  documentType: DocumentRequest["documentType"];
  purpose: string;
  otherPurpose?: string;
  situationDescription?: string;
  paymentReceipt?: Omit<MediaItem, "file">[];
  supportingDocuments?: Omit<MediaItem, "file">[];
  proofOfEligibility?: Omit<MediaItem, "file">[];
  eligibleForFreeCertification?: boolean;
  receiveVia: string;
  // Only stored for pickups. Forms convert their local "YYYY-MM-DDTHH:MM" to a Date in the
  // browser, since the server runs in UTC. An unpicked "" arrives as null.
  preferredClaimAt?: Date | null;
};

function validatePreferredClaimAt(receiveVia: string, preferredClaimAt?: Date | null) {
  if (receiveVia !== PICKUP_DELIVERY_METHOD) return;
  if (!(preferredClaimAt instanceof Date) || Number.isNaN(preferredClaimAt.getTime())) {
    throw new Error("Please select a valid preferred claim date and time.");
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(preferredClaimAt);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  const claimDate = `${part("year")}-${part("month")}-${part("day")}`;
  const claimMinutes = Number(part("hour")) * 60 + Number(part("minute"));
  const claimWeekday = new Date(`${claimDate}T00:00:00Z`).getUTCDay();
  const now = getPhilippineTime();
  const latestDate = new Date(`${now.date}T00:00:00Z`);
  latestDate.setUTCDate(latestDate.getUTCDate() + 7);
  const latestClaimDate = latestDate.toISOString().slice(0, 10);

  if (claimDate < now.date || claimDate > latestClaimDate) {
    throw new Error("Preferred claim date must be within the next 7 days.");
  }
  if (claimWeekday === 0 || claimWeekday === 6) {
    throw new Error("Claims can only be scheduled Monday to Friday.");
  }
  if (
    claimMinutes < 8 * 60 ||
    claimMinutes > 17 * 60 ||
    claimMinutes % 30 !== 0 ||
    part("second") !== "00" ||
    preferredClaimAt.getUTCMilliseconds() !== 0
  ) {
    throw new Error("Claims must be scheduled every 30 minutes from 8:00 AM to 5:00 PM.");
  }

  if (claimDate === now.date) {
    const earliestToday = Math.ceil(Math.max(now.minutes + 15, 8 * 60) / 30) * 30;
    if (earliestToday > 17 * 60 || claimMinutes < earliestToday) {
      throw new Error("Today's available claim times have passed. Please choose another date or time.");
    }
  }
}

function validateDocumentRequestAttachments(
  data: Pick<
    CreateDocumentRequestInput,
    | "documentType"
    | "purpose"
    | "eligibleForFreeCertification"
    | "proofOfEligibility"
    | "supportingDocuments"
  >
) {
  if (
    data.eligibleForFreeCertification &&
    (
      (data.documentType !== "Barangay Clearance" &&
        data.documentType !== "Additional Transactions") ||
      !data.proofOfEligibility?.length
    )
  ) {
    throw new Error("Free certification eligibility requires proof of eligibility.");
  }
  if (
    data.documentType === "Barangay Clearance" &&
    data.eligibleForFreeCertification &&
    !isPaidClearancePurpose(data.purpose)
  ) {
    throw new Error("Free certification eligibility is only available for paid clearance purposes.");
  }
  if (
    data.documentType === "Barangay Clearance" &&
    isBusinessClearancePurpose(data.purpose) &&
    (data.supportingDocuments?.length ?? 0) < 1
  ) {
    throw new Error("Business clearance requires a lease contract and DTI or SEC registration.");
  }
  if (
    data.documentType === "Medical / Lab Assistance" &&
    (data.supportingDocuments?.length ?? 0) < 1
  ) {
    throw new Error("Medical / Lab Assistance requires a Barangay Clearance and Certificate of Indigency.");
  }
}

async function checkPayment(
  data: UpdateDocumentRequestInput,
  current?: Pick<DocumentRequest, "id" | "purpose" | "paymentReceipt">
): Promise<PaymentCheckResult> {
  const receipt = data.paymentReceipt?.[0];
  // An edit that keeps the purpose and receipt keeps the payment as it is, even if the fee changed since.
  if (current && data.purpose === current.purpose && receipt?.key === current.paymentReceipt[0]?.key) return {};

  const { clearancePurposeFees, additionalTransactionsPurposeFees, gcashNumber, gcashAccountName } =
    await getBarangaySettings();
  const fees: Record<string, number> = { ...clearancePurposeFees, ...additionalTransactionsPurposeFees };
  return checkReceipt({
    receipt,
    amountDue: data.eligibleForFreeCertification ? 0 : fees[data.purpose] ?? 0,
    gcashNumber,
    gcashAccountName,
    current: current && { type: "document-request", id: current.id },
  });
}

// A message the user should read is returned as `{ error }` instead of thrown (see createCourtReservation).
export async function createDocumentRequest(data: CreateDocumentRequestInput) {
  const { userId } = await requireSubmitter();
  validateDocumentRequestAttachments(data);

  const isPickup = data.receiveVia === PICKUP_DELIVERY_METHOD;
  validatePreferredClaimAt(data.receiveVia, data.preferredClaimAt);

  const payment = await checkPayment(data);
  if ("error" in payment) return { error: payment.error };

  const [created] = await db
    .insert(documentRequestsTable)
    .values({
      documentType: data.documentType,
      requesterId: userId,
      purpose: data.purpose,
      otherPurpose: data.otherPurpose,
      situationDescription: data.situationDescription,
      paymentReceipt: data.paymentReceipt ?? [],
      ...payment,
      supportingDocuments: data.supportingDocuments ?? [],
      proofOfEligibility: data.eligibleForFreeCertification ? data.proofOfEligibility ?? [] : [],
      eligibleForFreeCertification: data.eligibleForFreeCertification ?? false,
      receiveVia: data.receiveVia,
      preferredClaimAt: isPickup ? data.preferredClaimAt : null,
    })
    // Another request used the same receipt after the check above.
    .onConflictDoNothing()
    .returning({ id: documentRequestsTable.id });
  if (!created) return { error: PAYMENT_REFERENCE_NUMBER_USED_ERROR };
}

export type UpdateDocumentRequestInput = Omit<CreateDocumentRequestInput, "documentType">;

export async function updateDocumentRequest(id: number, data: UpdateDocumentRequestInput) {
  const { userId } = await requireSubmitter();
  const [request] = await db
    .select({
      id: documentRequestsTable.id,
      documentType: documentRequestsTable.documentType,
      purpose: documentRequestsTable.purpose,
      paymentReceipt: documentRequestsTable.paymentReceipt,
    })
    .from(documentRequestsTable)
    .where(
      and(
        eq(documentRequestsTable.id, id),
        eq(documentRequestsTable.requesterId, userId),
        eq(documentRequestsTable.status, "Pending")
      )
    );

  if (!request) return { error: "This request can no longer be edited." };

  validateDocumentRequestAttachments({ ...data, documentType: request.documentType });

  const isPickup = data.receiveVia === PICKUP_DELIVERY_METHOD;
  validatePreferredClaimAt(data.receiveVia, data.preferredClaimAt);

  const payment = await checkPayment(data, request);
  if ("error" in payment) return { error: payment.error };

  const [updatedRequest] = await db
    .update(documentRequestsTable)
    .set({
      purpose: data.purpose,
      otherPurpose: data.otherPurpose,
      situationDescription: data.situationDescription,
      paymentReceipt: data.paymentReceipt ?? [],
      ...payment,
      supportingDocuments: data.supportingDocuments ?? [],
      proofOfEligibility: data.eligibleForFreeCertification ? data.proofOfEligibility ?? [] : [],
      eligibleForFreeCertification: data.eligibleForFreeCertification ?? false,
      receiveVia: data.receiveVia,
      preferredClaimAt: isPickup ? data.preferredClaimAt : null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(documentRequestsTable.id, id),
        eq(documentRequestsTable.requesterId, userId),
        eq(documentRequestsTable.status, "Pending")
      )
    )
    .returning({ id: documentRequestsTable.id });

  if (!updatedRequest) {
    return { error: "This request can no longer be edited." };
  }
}

export type DocumentRequestWithRequester = DocumentRequest & {
  requesterName: string;
  requesterEmail: string;
  handlerName: string | null;
};

const MY_DOCUMENT_REQUESTS_PAGE_SIZE = 10;

export type MyDocumentRequestsPage = {
  items: DocumentRequestWithRequester[];
  nextOffset: number | null;
};

const DOCUMENT_REQUESTS_PAGE_SIZE = 20;

export type DocumentRequestsPage = {
  items: DocumentRequestWithRequester[];
  nextOffset: number | null;
};

async function fetchDocumentRequestsPage(
  conditions: Parameters<typeof and>,
  offset: number,
  pageSize: number,
  orderFn: typeof asc | typeof desc = desc
): Promise<DocumentRequestsPage> {
  const { isAdmin } = await getAuthRole();
  const requests = await db
    .select()
    .from(documentRequestsTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(orderFn(documentRequestsTable.createdAt), orderFn(documentRequestsTable.id))
    .limit(pageSize)
    .offset(offset);

  if (requests.length === 0) return { items: [], nextOffset: null };

  // Requester/handler display info lives in Clerk, not the DB, so batch-fetch and join in memory.
  // Also tolerates a since-deleted Clerk user when every row shares one requester id.
  const uniqueRequesterIds = [...new Set(requests.map((r) => r.requesterId))];
  const uniqueHandlerIds = [...new Set(requests.map((r) => r.handlerId).filter((id) => id !== null))];
  const displayMap = await getUserDisplayInfoMap([...uniqueRequesterIds, ...uniqueHandlerIds]);

  return {
    items: requests.map((request) => {
      const info = displayMap.get(request.requesterId)!;
      const handlerName = request.handlerId
        ? displayMap.get(request.handlerId)!.fullName
        : null;
      return {
        ...request,
        receiptIssues: isAdmin ? request.receiptIssues : null,
        requesterName: info.fullName,
        requesterEmail: info.email,
        handlerName,
      };
    }),
    nextOffset: requests.length < pageSize ? null : offset + requests.length,
  };
}

export async function getMyDocumentRequests({
  offset = 0,
}: { offset?: number } = {}): Promise<MyDocumentRequestsPage> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  return fetchDocumentRequestsPage(
    [eq(documentRequestsTable.requesterId, userId)],
    offset,
    MY_DOCUMENT_REQUESTS_PAGE_SIZE
  );
}

export async function getDocumentRequestsByUser(
  userId: string,
  { offset = 0 }: { offset?: number } = {}
): Promise<MyDocumentRequestsPage> {
  const { userId: authUserId, isAdmin } = await getAuthRole();
  if (!authUserId) throw new Error("Unauthorized");
  if (authUserId !== userId && !isAdmin) throw new Error("Forbidden");

  return fetchDocumentRequestsPage(
    [eq(documentRequestsTable.requesterId, userId)],
    offset,
    MY_DOCUMENT_REQUESTS_PAGE_SIZE
  );
}

// Backs the `?view=<id>` deep link: the admin page's (e.g. from the home page's Needs Attention
// queue) and the resident page's (from a notification), so residents only get their own.
export async function getDocumentRequestById(id: number): Promise<DocumentRequestWithRequester | null> {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");

  const conditions = [eq(documentRequestsTable.id, id)];
  if (!isAdmin) conditions.push(eq(documentRequestsTable.requesterId, userId));

  const { items } = await fetchDocumentRequestsPage(conditions, 0, 1);
  return items[0] ?? null;
}

export async function getDocumentRequests({
  offset = 0,
  search,
  documentTypes,
  statuses,
  receiveVia,
  dateFrom,
  dateTo,
  sortOrder = "newest",
  handledByMe = false,
}: {
  offset?: number;
  search?: string;
  documentTypes?: DocumentRequest["documentType"][];
  statuses?: DocumentRequest["status"][];
  receiveVia?: string[];
  dateFrom?: string;
  dateTo?: string;
  sortOrder?: "newest" | "oldest";
  handledByMe?: boolean;
} = {}): Promise<DocumentRequestsPage> {
  const adminId = await requireAdmin();

  const client = await clerkClient();
  const conditions = [];

  if (handledByMe) {
    conditions.push(eq(documentRequestsTable.handlerId, adminId));
  }

  if (documentTypes?.length) {
    conditions.push(inArray(documentRequestsTable.documentType, documentTypes));
  }
  if (statuses?.length) {
    conditions.push(inArray(documentRequestsTable.status, statuses));
  }
  if (receiveVia?.length) {
    conditions.push(inArray(documentRequestsTable.receiveVia, receiveVia));
  }
  if (dateFrom) {
    conditions.push(gte(documentRequestsTable.createdAt, new Date(`${dateFrom}T00:00:00+08:00`)));
  }
  if (dateTo) {
    conditions.push(lte(documentRequestsTable.createdAt, new Date(`${dateTo}T23:59:59.999+08:00`)));
  }

  const trimmedSearch = search?.trim();
  if (trimmedSearch) {
    // Requester name/email lives in Clerk, not the DB, so match it there and filter
    // the DB query down to the matched requester IDs. A reference number matches its request's id.
    const { data: matchedUsers } = await client.users.getUserList({ query: trimmedSearch, limit: 100 });
    const referencePattern = referenceNumberSearchPattern(trimmedSearch);

    const searchConditions = [];
    if (matchedUsers.length > 0) {
      searchConditions.push(
        inArray(
          documentRequestsTable.requesterId,
          matchedUsers.map((u) => u.id)
        )
      );
    }
    if (referencePattern !== null) {
      searchConditions.push(like(sql`${documentRequestsTable.id}::text`, referencePattern));
    }
    if (searchConditions.length === 0) return { items: [], nextOffset: null };

    conditions.push(or(...searchConditions));
  }

  const orderFn = sortOrder === "oldest" ? asc : desc;

  return fetchDocumentRequestsPage(conditions, offset, DOCUMENT_REQUESTS_PAGE_SIZE, orderFn);
}

export type DocumentRequestStats = {
  total: number;
  pending: number;
};

export async function getDocumentRequestStats(): Promise<DocumentRequestStats> {
  await requireAdmin();

  const [totalResult, pendingResult] = await Promise.all([
    db.select({ count: count() }).from(documentRequestsTable),
    db
      .select({ count: count() })
      .from(documentRequestsTable)
      .where(eq(documentRequestsTable.status, "Pending")),
  ]);

  return {
    total: totalResult[0]?.count ?? 0,
    pending: pendingResult[0]?.count ?? 0,
  };
}

export async function deleteDocumentRequest(id: number) {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");

  const [existing] = await db
    .select()
    .from(documentRequestsTable)
    .where(eq(documentRequestsTable.id, id));
  if (!existing) throw new Error("Document request not found");
  if (existing.requesterId !== userId && !isAdmin) throw new Error("Forbidden");
  if (existing.status !== "Pending" && !isAdmin) throw new Error("Only pending requests can be deleted.");

  await db.delete(documentRequestsTable).where(eq(documentRequestsTable.id, id));
  await notifyDeletion({
    userId: existing.requesterId,
    actorId: userId,
    type: "document-request",
    referenceId: id,
    subject: `${existing.documentType} request`,
  });

  if (isAdmin) {
    const requester = await getUserDisplayInfo(existing.requesterId);
    await logAudit({
      action: "deleted",
      entityType: "document-request",
      entityId: id,
      summary: `Deleted ${formatReferenceNumber(id)} (${existing.documentType}, ${existing.status}) requested by ${requester.fullName}`,
    });
  }
}

export type DocumentRequestStatusDetails = {
  message: string;
  attachments?: Omit<MediaItem, "file">[];
};

export async function setDocumentRequestStatus(
  id: number,
  status: DocumentRequest["status"],
  details?: DocumentRequestStatusDetails
) {
  const handlerId = await requireAdmin();
  if (status === "Expired") {
    throw new Error("Document requests can only be marked as Expired automatically.");
  }

  const [existing] = await db
    .select()
    .from(documentRequestsTable)
    .where(eq(documentRequestsTable.id, id));
  if (!existing) throw new Error("Document request not found");
  if (existing.status === status) return;
  if (status === "Claimed" && existing.status !== "Ready for Pickup") {
    throw new Error("Only requests that are Ready for Pickup can be marked as Claimed.");
  }

  // A rejected request's payment can be used again, so it can't come back once it was.
  if (existing.status === "Rejected" && existing.paymentReferenceNumber) {
    const usedBy = await findPaymentReferenceUse(existing.paymentReferenceNumber, { type: "document-request", id });
    if (usedBy) {
      return { error: `This request's payment reference number is now used for ${usedBy}, so it has to stay rejected.` };
    }
  }

  const updated = await db
    .update(documentRequestsTable)
    .set({
      status,
      handlerId: status === "Pending" ? null : handlerId,
      readyForPickupAt:
        status === "Ready for Pickup" && existing.receiveVia === PICKUP_DELIVERY_METHOD ? new Date() : null,
      claimedAt: status === "Claimed" ? new Date() : null,
      updatedAt: new Date(),
      // Claimed, and Ready for Pickup set back from Claimed (no details), keep the existing pickup
      // message and attachments.
      ...(status === "Ready for Pickup" || status === "Claimed"
        ? details
          ? { pickupMessage: details.message, pickupAttachments: details.attachments ?? [] }
          : {}
        : { pickupMessage: null, pickupAttachments: [] }),
      ...(status === "Rejected"
        ? details
          ? { rejectionReason: details.message, rejectionAttachments: details.attachments ?? [] }
          : {}
        : { rejectionReason: null, rejectionAttachments: [] }),
    })
    .where(
      status === "Claimed"
        ? and(
            eq(documentRequestsTable.id, id),
            eq(documentRequestsTable.status, "Ready for Pickup")
          )
        : eq(documentRequestsTable.id, id)
    )
    .returning({ id: documentRequestsTable.id });

  if (status === "Claimed" && updated.length === 0) {
    throw new Error("Only requests that are Ready for Pickup can be marked as Claimed.");
  }

  await notifyStatusChange({
    userId: existing.requesterId,
    actorId: handlerId,
    type: "document-request",
    referenceId: id,
    subject: `${existing.documentType} request`,
    previousStatus: existing.status,
    status,
  });

  await logAudit({
    action: "status-changed",
    entityType: "document-request",
    entityId: id,
    summary: `Changed ${formatReferenceNumber(id)} (${existing.documentType}) from ${existing.status} to ${status}`,
    changes: details ? [{ label: "Message", from: null, to: details.message }] : [],
  });
}

// Opening the Submission Info of a Ready for Pickup online soft copy is how the requester
// receives it, so the dialog calls this to mark it Claimed. A no-op for any other request.
export async function claimSoftCopyDocumentRequest(id: number) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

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
}
