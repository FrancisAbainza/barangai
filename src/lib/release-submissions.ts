import { and, eq } from "drizzle-orm";
import { db } from "@/db/config";
import { businessesTable, complaintsTable, documentRequestsTable } from "@/db/schema";

// Unfinished submissions are only in the review queue of the admin handling them. When that admin can
// no longer handle them, this clears the handler, which puts them in every admin's queue. Finished
// ones keep theirs, as a record of who handled them.
export async function releaseSubmissions(adminId: string) {
  await db.batch([
    db
      .update(documentRequestsTable)
      .set({ handlerId: null })
      .where(and(eq(documentRequestsTable.status, "Processing"), eq(documentRequestsTable.handlerId, adminId))),
    db
      .update(complaintsTable)
      .set({ handlerId: null })
      .where(and(eq(complaintsTable.status, "In Progress"), eq(complaintsTable.handlerId, adminId))),
    db
      .update(businessesTable)
      .set({ handlerId: null })
      .where(and(eq(businessesTable.status, "Processing"), eq(businessesTable.handlerId, adminId))),
  ]);
}
