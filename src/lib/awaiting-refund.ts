// Server-only — never import in Client Components.
import { and, eq, sql } from "drizzle-orm";
import { courtReservationsTable } from "@/db/schema";

// The query version of `isAwaitingRefund` (src/lib/pages/court-reservations.ts).
export const awaitingRefundCondition = and(
  eq(courtReservationsTable.status, "Expired"),
  sql`json_array_length(${courtReservationsTable.gcashPayment}) > 0`
);
