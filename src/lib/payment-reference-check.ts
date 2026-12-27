// Server-only — never import in Client Components.
import { and, ne, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { db } from "@/db/config";
import { courtReservationsTable, documentRequestsTable } from "@/db/schema";
import { formatReferenceNumber as formatCourtReservationReference } from "@/lib/pages/court-reservations";
import { formatReferenceNumber as formatDocumentRequestReference } from "@/lib/pages/document-requests";

export const PAYMENT_REFERENCE_NUMBER_USED_ERROR =
  "This receipt was already used for another submission. Upload the receipt of a different payment.";

export type PaidSubmission = { type: "document-request" | "court-reservation"; id: number };

// The AI can mistake O for 0 and I or L for 1, so they count as the same.
function isSameReferenceNumber(column: PgColumn, referenceNumber: string) {
  return sql`translate(${column}, 'OIL', '011') = translate(${referenceNumber}, 'OIL', '011')`;
}

// The submission a payment reference number was already used for (e.g. "DR-12"), other than
// `current`, or null. Rejected ones don't count, because a resident whose receipt was rejected
// submits again with the same payment. Each table also has a unique index for this, but only
// this check covers both tables.
export async function findPaymentReferenceUse(referenceNumber: string, current?: PaidSubmission) {
  const [[request], [reservation]] = await Promise.all([
    db
      .select({ id: documentRequestsTable.id })
      .from(documentRequestsTable)
      .where(
        and(
          isSameReferenceNumber(documentRequestsTable.paymentReferenceNumber, referenceNumber),
          ne(documentRequestsTable.status, "Rejected"),
          current?.type === "document-request" ? ne(documentRequestsTable.id, current.id) : undefined
        )
      )
      .limit(1),
    db
      .select({ id: courtReservationsTable.id })
      .from(courtReservationsTable)
      .where(
        and(
          isSameReferenceNumber(courtReservationsTable.paymentReferenceNumber, referenceNumber),
          ne(courtReservationsTable.status, "Rejected"),
          current?.type === "court-reservation" ? ne(courtReservationsTable.id, current.id) : undefined
        )
      )
      .limit(1),
  ]);

  if (request) return formatDocumentRequestReference(request.id);
  if (reservation) return formatCourtReservationReference(reservation.id);
  return null;
}
