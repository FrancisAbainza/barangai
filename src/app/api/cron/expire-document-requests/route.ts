import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/config";
import { documentRequestsTable } from "@/db/schema";
import { getCronAuthError } from "@/lib/cron";
import { notifyStatusChange } from "@/lib/notify";
import { PICKUP_DELIVERY_METHOD } from "@/lib/pages/document-requests";

const PICKUP_EXPIRATION_MS = 7 * 24 * 60 * 60 * 1000;

// Vercel can skip a run or repeat one, so it takes every overdue request, and notifies only for the ones
// it changed.
export async function GET(request: Request) {
  const authError = getCronAuthError(request);
  if (authError) return authError;

  const cutoff = new Date(Date.now() - PICKUP_EXPIRATION_MS);
  const expiredRequests = await db
    .update(documentRequestsTable)
    .set({ status: "Expired", updatedAt: new Date() })
    .where(
      and(
        eq(documentRequestsTable.status, "Ready for Pickup"),
        eq(documentRequestsTable.receiveVia, PICKUP_DELIVERY_METHOD),
        sql`COALESCE(${documentRequestsTable.readyForPickupAt}, ${documentRequestsTable.updatedAt}) <= ${cutoff}`
      )
    )
    .returning({
      id: documentRequestsTable.id,
      requesterId: documentRequestsTable.requesterId,
      documentType: documentRequestsTable.documentType,
    });

  await Promise.all(
    expiredRequests.map(({ id, requesterId, documentType }) =>
      notifyStatusChange({
        userId: requesterId,
        type: "document-request",
        referenceId: id,
        subject: `${documentType} request`,
        previousStatus: "Ready for Pickup",
        status: "Expired",
      })
    )
  );

  return NextResponse.json({ expiredCount: expiredRequests.length });
}
