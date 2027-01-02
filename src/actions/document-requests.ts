"use server";

import { auth } from "@clerk/nextjs/server";
import { getAuthRole, requireAdmin, requireSubmitter } from "@/lib/auth";
import { getUserDisplayInfo, getUserDisplayInfoMap } from "@/lib/clerk-users";
import { db } from "@/db/config";
import { documentRequestsTable, type BarangaySettings, type DocumentRequest } from "@/db/schema";
import { and, asc, count, desc, eq, gte, inArray, isNull, like, lte, or, sql } from "drizzle-orm";
import { notifyDeletion, notifyExcessRefund, notifyStatusChange } from "@/lib/notify";
import { getAuditChanges, logAudit } from "@/lib/audit";
import { censorFields } from "@/lib/profanity";
import {
  canRecordExcessRefund,
  formatDocumentRequestFee,
  formatReferenceNumber,
  ONLINE_SOFT_COPY_DELIVERY_METHOD,
  PICKUP_DELIVERY_METHOD,
  referenceNumberSearchPattern,
  defaultPickupMessage,
} from "@/lib/pages/document-requests";
import { parseExcessRefund } from "@/lib/excess-refund";
import type { ExcessRefundFormValues } from "@/schemas/excess-refund-schema";
import { PAYMENT_REFERENCE_NUMBER_USED_ERROR } from "@/lib/payment-receipt";
import { findPaymentReferenceUse } from "@/lib/payment-reference-check";
import { checkReceipt, type PaymentCheckResult } from "@/lib/receipt-check";
import {
  buildReviewQueue,
  CHANGED_WHILE_SAVING_ERROR,
  getChangedSinceSeenError,
  type ReviewQueue,
} from "@/lib/review-queue";
import { getBarangaySettings } from "@/actions/settings";
import type { MediaItem } from "@/components/file-uploader";
import type z from "zod";
import { assertOwnUploads } from "@/lib/submission-files";
import { findSubmitterIds, resolveWalkInAuthor, WALK_IN_NOT_FOUND_ERROR } from "@/lib/walk-ins";
import { getAdditionalTransactionsDocumentRequestFormSchema } from "@/schemas/additional-transactions-document-request-schema";
import {
  getClearanceDocumentRequestFormSchema,
  normalizeClearanceRequestValues,
} from "@/schemas/clearance-document-request-schema";
import { indigencyDocumentRequestFormSchema } from "@/schemas/indigency-document-request-schema";
import { getMedicalAssistanceDocumentRequestFormSchema } from "@/schemas/medical-assistance-document-request-schema";
import { noObjectionDocumentRequestFormSchema } from "@/schemas/no-objection-document-request-schema";
import { residencyDocumentRequestFormSchema } from "@/schemas/residency-document-request-schema";
import { soloParentDocumentRequestFormSchema } from "@/schemas/solo-parent-document-request-schema";
import { getWalkInStatusError, type WalkInPayment, type WalkInStatus } from "@/schemas/walk-in-schema";
import { SOFT_COPY_REQUIRED_ERROR } from "@/schemas/document-request-pickup-schema";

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
  // Only for a walk-in.
  walkInPayment?: WalkInPayment;
};

const getFormSchemas = (isWalkIn: boolean) => ({
  "Barangay Clearance": getClearanceDocumentRequestFormSchema(isWalkIn).transform(normalizeClearanceRequestValues),
  "Additional Transactions": getAdditionalTransactionsDocumentRequestFormSchema(isWalkIn),
  "Certificate of Residency": residencyDocumentRequestFormSchema,
  "Certificate of No Objection": noObjectionDocumentRequestFormSchema,
  "Certificate of Indigency": indigencyDocumentRequestFormSchema,
  "Solo Parent Certification": soloParentDocumentRequestFormSchema,
  "Medical / Lab Assistance": getMedicalAssistanceDocumentRequestFormSchema(isWalkIn),
}) satisfies Record<DocumentRequest["documentType"], z.ZodType>;

// Checks a request against its form's schema, since the action can be called without the form. Fields
// that the document type doesn't have are dropped.
function parseDocumentRequest(
  documentType: DocumentRequest["documentType"],
  data: UpdateDocumentRequestInput,
  userId: string,
  { saved, isWalkIn = false }: {
    saved?: Pick<DocumentRequest, "paymentReceipt" | "supportingDocuments" | "proofOfEligibility">;
    isWalkIn?: boolean;
  } = {}
): { error: string } | { values: UpdateDocumentRequestInput } {
  const result = getFormSchemas(isWalkIn)[documentType].safeParse(
    censorFields(data, ["otherPurpose", "situationDescription"])
  );
  if (!result.success) return { error: `${result.error.issues[0].message}.` };

  const values: UpdateDocumentRequestInput = result.data;
  assertOwnUploads(values.paymentReceipt ?? [], "document-requests/payment-receipts", userId, saved?.paymentReceipt);
  assertOwnUploads(
    values.supportingDocuments ?? [],
    "document-requests/supporting-documents",
    userId,
    saved?.supportingDocuments
  );
  assertOwnUploads(
    values.proofOfEligibility ?? [],
    "document-requests/eligibility-proofs",
    userId,
    saved?.proofOfEligibility
  );
  return { values };
}

function getAmountDue(
  data: Pick<UpdateDocumentRequestInput, "purpose" | "eligibleForFreeCertification">,
  {
    clearancePurposeFees,
    additionalTransactionsPurposeFees,
  }: Pick<BarangaySettings, "clearancePurposeFees" | "additionalTransactionsPurposeFees">
) {
  const fees: Record<string, number> = { ...clearancePurposeFees, ...additionalTransactionsPurposeFees };
  return data.eligibleForFreeCertification ? 0 : fees[data.purpose] ?? 0;
}

async function checkPayment(
  data: UpdateDocumentRequestInput,
  current?: Pick<DocumentRequest, "id" | "purpose" | "paymentReceipt" | "eligibleForFreeCertification">
): Promise<PaymentCheckResult> {
  const receipt = data.paymentReceipt?.[0];
  // An edit that keeps the purpose and receipt keeps the payment as it is, even if the fee changed since.
  if (
    current &&
    data.purpose === current.purpose &&
    !!data.eligibleForFreeCertification === current.eligibleForFreeCertification &&
    receipt?.key === current.paymentReceipt[0]?.key
  ) {
    return {};
  }

  const settings = await getBarangaySettings();
  return checkReceipt({
    receipt,
    amountDue: getAmountDue(data, settings),
    gcashNumber: settings.gcashNumber,
    gcashAccountName: settings.gcashAccountName,
    current: current && { type: "document-request", id: current.id },
  });
}

// A message the user should read is returned as `{ error }` instead of thrown (see createCourtReservation).
export async function createDocumentRequest({ documentType, ...input }: CreateDocumentRequestInput) {
  const { userId } = await requireSubmitter();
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
      purpose: data.purpose,
      otherPurpose: data.otherPurpose,
      situationDescription: data.situationDescription,
      paymentReceipt: data.paymentReceipt ?? [],
      ...payment,
      supportingDocuments: data.supportingDocuments ?? [],
      proofOfEligibility: data.eligibleForFreeCertification ? data.proofOfEligibility ?? [] : [],
      eligibleForFreeCertification: data.eligibleForFreeCertification ?? false,
      receiveVia: data.receiveVia,
    })
    // Another request used the same receipt after the check above.
    .onConflictDoNothing()
    .returning({ id: documentRequestsTable.id });
  if (!created) return { error: PAYMENT_REFERENCE_NUMBER_USED_ERROR };
}

// Saves a request for a resident who came to the barangay hall, chosen from the RBIM by their key (see
// getPersonKey). It's always picked up there, and can also be paid in cash or when it's claimed. It can be
// saved with the status it already has.
export async function encodeDocumentRequest(
  personKey: string,
  { documentType, ...input }: CreateDocumentRequestInput,
  walkInStatus: WalkInStatus<"document-request">
) {
  const userId = await requireAdmin();
  const statusError = getWalkInStatusError("document-request", walkInStatus);
  if (statusError) return { error: statusError };
  const { status, message } = censorFields(walkInStatus, ["message"]);
  const parsed = parseDocumentRequest(
    documentType,
    { ...input, receiveVia: PICKUP_DELIVERY_METHOD },
    userId,
    { isWalkIn: true }
  );
  if ("error" in parsed) return { error: parsed.error };
  const data = parsed.values;

  const amountDue = getAmountDue(data, await getBarangaySettings());
  const method = amountDue > 0 ? data.walkInPayment?.method : undefined;
  if (status === "Claimed" && method === "Pay when claiming") {
    return { error: "A claimed request has already been paid. Select Cash or GCash." };
  }
  const paymentReceipt = method === "GCash" ? data.paymentReceipt ?? [] : [];
  const payment = await checkPayment({ ...data, paymentReceipt });
  if ("error" in payment) return { error: payment.error };

  const author = await resolveWalkInAuthor(personKey);
  if (!author) return { error: WALK_IN_NOT_FOUND_ERROR };

  const [created] = await db
    .insert(documentRequestsTable)
    .values({
      documentType,
      requesterId: author.id,
      encodedBy: userId,
      purpose: data.purpose,
      otherPurpose: data.otherPurpose,
      situationDescription: data.situationDescription,
      paymentReceipt,
      ...payment,
      ...(method === "Cash"
        ? { officialReceiptNumber: data.walkInPayment!.officialReceiptNumber, cashAmount: amountDue.toString() }
        : {}),
      supportingDocuments: data.supportingDocuments ?? [],
      proofOfEligibility: data.eligibleForFreeCertification ? data.proofOfEligibility ?? [] : [],
      eligibleForFreeCertification: data.eligibleForFreeCertification ?? false,
      receiveVia: data.receiveVia,
      status,
      handlerId: status === "Pending" ? null : userId,
      readyForPickupAt: status === "Ready for Pickup" ? new Date() : null,
      claimedAt: status === "Claimed" ? new Date() : null,
      pickupMessage:
        status === "Ready for Pickup" ? defaultPickupMessage({ documentType, receiveVia: data.receiveVia }) : null,
      rejectionReason: status === "Rejected" ? message : null,
    })
    .onConflictDoNothing()
    .returning({ id: documentRequestsTable.id });
  if (!created) return { error: PAYMENT_REFERENCE_NUMBER_USED_ERROR };

  await logAudit({
    action: "created",
    entityType: "document-request",
    entityId: created.id,
    summary: `Encoded ${formatReferenceNumber(created.id)} (${documentType}) as ${status} for walk-in resident ${author.name}`,
  });
}

export type UpdateDocumentRequestInput = Omit<CreateDocumentRequestInput, "documentType">;

export async function updateDocumentRequest(id: number, input: UpdateDocumentRequestInput) {
  const { userId } = await requireSubmitter();
  const [request] = await db
    .select({
      id: documentRequestsTable.id,
      documentType: documentRequestsTable.documentType,
      purpose: documentRequestsTable.purpose,
      paymentReceipt: documentRequestsTable.paymentReceipt,
      supportingDocuments: documentRequestsTable.supportingDocuments,
      proofOfEligibility: documentRequestsTable.proofOfEligibility,
      eligibleForFreeCertification: documentRequestsTable.eligibleForFreeCertification,
    })
    .from(documentRequestsTable)
    .where(
      and(
        eq(documentRequestsTable.id, id),
        eq(documentRequestsTable.requesterId, userId),
        // Staff recorded the details and payment of an encoded one.
        isNull(documentRequestsTable.encodedBy),
        // Part of the payment was already returned.
        isNull(documentRequestsTable.excessRefund),
        eq(documentRequestsTable.status, "Pending")
      )
    );

  if (!request) return { error: "This request can no longer be edited." };

  const parsed = parseDocumentRequest(request.documentType, input, userId, { saved: request });
  if ("error" in parsed) return { error: parsed.error };
  const data = parsed.values;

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
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(documentRequestsTable.id, id),
        eq(documentRequestsTable.requesterId, userId),
        // Staff recorded the details and payment of an encoded one.
        isNull(documentRequestsTable.encodedBy),
        // Part of the payment was already returned.
        isNull(documentRequestsTable.excessRefund),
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
  encoderName: string | null;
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
  const encoderIds = requests.flatMap((r) => r.encodedBy ?? []);
  const displayMap = await getUserDisplayInfoMap([...uniqueRequesterIds, ...uniqueHandlerIds, ...encoderIds]);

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
        encoderName: request.encodedBy ? displayMap.get(request.encodedBy)!.fullName : null,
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
    // Requesters' names and emails aren't in this table, so filter down to the matched requester IDs.
    // A reference number matches its request's id.
    const matchedIds = await findSubmitterIds(trimmedSearch);
    const referencePattern = referenceNumberSearchPattern(trimmedSearch);

    const searchConditions = [];
    if (matchedIds.length > 0) {
      searchConditions.push(inArray(documentRequestsTable.requesterId, matchedIds));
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

// Backs the admin page's banner and stat cards. An admin's queue has every Pending request, and only
// the Processing ones they're handling, oldest first.
export async function getDocumentRequestQueue(
  seenIds: number[] = []
): Promise<ReviewQueue<DocumentRequestWithRequester>> {
  const adminId = await requireAdmin();

  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(documentRequestsTable),
    db
      .select({ id: documentRequestsTable.id, status: documentRequestsTable.status })
      .from(documentRequestsTable)
      .where(
        or(
          eq(documentRequestsTable.status, "Pending"),
          and(
            eq(documentRequestsTable.status, "Processing"),
            // Without a handler, theirs is no longer an admin (see releaseSubmissions).
            or(eq(documentRequestsTable.handlerId, adminId), isNull(documentRequestsTable.handlerId))
          )
        )
      )
      .orderBy(documentRequestsTable.createdAt, documentRequestsTable.id),
  ]);

  return buildReviewQueue({ total, rows, seenIds, getById: getDocumentRequestById });
}

// Saves that the excess of an overpayment was sent back, or corrects what was saved. The status stays the same.
export async function recordDocumentRequestExcessRefund(
  id: number,
  input: ExcessRefundFormValues,
  seenRefundedAt: string | null
) {
  const adminId = await requireAdmin();

  const [existing] = await db.select().from(documentRequestsTable).where(eq(documentRequestsTable.id, id));
  if (!existing) return { error: "This request was deleted, so a refund can't be recorded." };
  if (!canRecordExcessRefund(existing)) {
    return { error: `An excess refund can't be recorded for this request while it's ${existing.status}.` };
  }

  const parsed = parseExcessRefund(input, {
    saved: existing.excessRefund,
    seenRefundedAt,
    prefix: "document-requests/refund-receipts",
    adminId,
  });
  if ("error" in parsed) return { error: parsed.error };
  const { excessRefund } = parsed;

  const updated = await db
    .update(documentRequestsTable)
    .set({ excessRefund })
    .where(and(eq(documentRequestsTable.id, id), eq(documentRequestsTable.status, existing.status)))
    .returning({ id: documentRequestsTable.id });
  if (updated.length === 0) return { error: CHANGED_WHILE_SAVING_ERROR };

  const previousAmount = existing.excessRefund && formatDocumentRequestFee(existing.excessRefund.amount);
  const amount = formatDocumentRequestFee(excessRefund.amount);
  // Not for a correction that only changes the receipt or the note.
  if (amount !== previousAmount) {
    await notifyExcessRefund({
      userId: existing.requesterId,
      actorId: adminId,
      type: "document-request",
      referenceId: id,
      subject: `${existing.documentType} request`,
      amount,
    });
  }

  await logAudit({
    action: "excess-refunded",
    entityType: "document-request",
    entityId: id,
    summary: `${previousAmount ? "Edited" : "Recorded"} the excess refund of ${formatReferenceNumber(id)} (${existing.documentType})`,
    changes: getAuditChanges(
      { amount: previousAmount, note: existing.excessRefund?.note },
      { amount, note: excessRefund.note },
      { amount: "Amount Returned", note: "Note" }
    ),
  });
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
  if (existing.encodedBy && !isAdmin) throw new Error("Only the barangay can delete a request it encoded.");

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

// Messages the admin should read are returned as `{ error }` instead of thrown (see createCourtReservation).
export async function setDocumentRequestStatus(
  id: number,
  status: DocumentRequest["status"],
  details?: DocumentRequestStatusDetails,
  // The `updatedAt` of the request the admin was looking at, to refuse the change if someone else
  // changed the request since.
  seenUpdatedAt?: Date
) {
  const handlerId = await requireAdmin();
  details = details && censorFields(details, ["message"]);
  if (status === "Expired") {
    throw new Error("Document requests can only be marked as Expired automatically.");
  }

  const [existing] = await db
    .select()
    .from(documentRequestsTable)
    .where(eq(documentRequestsTable.id, id));
  if (!existing) return { error: "This request was deleted, so its status can't be changed." };
  const changedError = getChangedSinceSeenError("request", existing, seenUpdatedAt);
  if (changedError) return { error: changedError };
  if (existing.status === status) return;
  if (status === "Claimed" && existing.status !== "Ready for Pickup") {
    throw new Error("Only requests that are Ready for Pickup can be marked as Claimed.");
  }
  // Going back from Claimed has no details, and keeps the soft copy it already has.
  if (
    status === "Ready for Pickup" &&
    existing.receiveVia === ONLINE_SOFT_COPY_DELIVERY_METHOD &&
    (details || existing.status !== "Claimed") &&
    !details?.attachments?.length
  ) {
    return { error: SOFT_COPY_REQUIRED_ERROR };
  }

  // A rejected request's payment can be used again, so it can't come back once it was.
  if (existing.status === "Rejected" && existing.paymentReferenceNumber) {
    const usedBy = await findPaymentReferenceUse(existing.paymentReferenceNumber, { type: "document-request", id });
    if (usedBy) {
      return { error: `This request's payment reference number is now used for ${usedBy}, so it has to stay rejected.` };
    }
  }

  const [updated] = await db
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
    .where(and(eq(documentRequestsTable.id, id), eq(documentRequestsTable.status, existing.status)))
    .returning({ id: documentRequestsTable.id });
  if (!updated) return { error: CHANGED_WHILE_SAVING_ERROR };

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
