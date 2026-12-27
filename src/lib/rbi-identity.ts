import { eq, sql } from "drizzle-orm";
import { db } from "@/db/config";
import { rbiRecordsTable } from "@/db/schema";
import { normalizeEmail, normalizeName } from "@/lib/normalization";

export type ResidentIdentityCheckResult =
  | { status: "verified" }
  | { status: "email_not_found" }
  | { status: "name_mismatch" };

export type ResidentIdentityResult =
  | {
      status: "verified";
      record: typeof rbiRecordsTable.$inferSelect;
      matchingRecordCount: number;
    }
  | Exclude<ResidentIdentityCheckResult, { status: "verified" }>;

export async function verifyResidentIdentityAgainstRBI({
  email,
  firstName,
  lastName,
}: {
  email: string | null;
  firstName: string;
  lastName: string;
}): Promise<ResidentIdentityResult> {
  if (!email) return { status: "email_not_found" };

  const normalizedFirstName = normalizeName(firstName);
  const normalizedLastName = normalizeName(lastName);
  if (!normalizedFirstName || !normalizedLastName) {
    return { status: "name_mismatch" };
  }

  const records = await db
    .select()
    .from(rbiRecordsTable)
    .where(eq(sql`lower(trim(${rbiRecordsTable.email}))`, normalizeEmail(email)));

  if (records.length === 0) return { status: "email_not_found" };

  const matchingRecords = records.filter(
    (record) =>
      normalizeName(record.firstName) === normalizedFirstName &&
      normalizeName(record.lastName) === normalizedLastName,
  );

  const record = matchingRecords[0];
  return record
    ? { status: "verified", record, matchingRecordCount: matchingRecords.length }
    : { status: "name_mismatch" };
}
