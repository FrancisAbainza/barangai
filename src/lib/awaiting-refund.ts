// Server-only — never import in Client Components.
import { and, eq, isNotNull, or, sql } from "drizzle-orm";
import { courtReservationsTable } from "@/db/schema";

// The query version of `isAwaitingRefund` (src/lib/pages/court-reservations.ts).
export const awaitingRefundCondition = and(
  eq(courtReservationsTable.status, "Expired"),
  or(
    sql`json_array_length(${courtReservationsTable.gcashPayment}) > 0`,
    isNotNull(courtReservationsTable.officialReceiptNumber)
  )
);
