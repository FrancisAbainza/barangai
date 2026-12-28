import { NextResponse } from "next/server";
import { and, eq, lt } from "drizzle-orm";
import { db } from "@/db/config";
import { courtReservationsTable } from "@/db/schema";
import { getCronAuthError } from "@/lib/cron";
import { notifyStatusChange } from "@/lib/notify";
import { formatReservationDate, getCourtReservationTodayDate } from "@/lib/pages/court-reservations";

// Runs just after midnight in the Philippines (vercel.json is in UTC). Vercel can skip a run or
// repeat one, so it takes every past Pending reservation, and notifies only for the ones it changed.
export async function GET(request: Request) {
  const authError = getCronAuthError(request);
  if (authError) return authError;

  const expiredReservations = await db
    .update(courtReservationsTable)
    .set({ status: "Expired", updatedAt: new Date() })
    .where(
      and(
        eq(courtReservationsTable.status, "Pending"),
        lt(courtReservationsTable.date, getCourtReservationTodayDate())
      )
    )
    .returning({
      id: courtReservationsTable.id,
      requesterId: courtReservationsTable.requesterId,
      date: courtReservationsTable.date,
    });

  await Promise.all(
    expiredReservations.map(({ id, requesterId, date }) =>
      notifyStatusChange({
        userId: requesterId,
        type: "court-reservation",
        referenceId: id,
        subject: `court reservation for ${formatReservationDate(date)}`,
        previousStatus: "Pending",
        status: "Expired",
      })
    )
  );

  return NextResponse.json({ expiredCount: expiredReservations.length });
}
