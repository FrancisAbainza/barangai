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
    }
  | Exclude<ResidentIdentityCheckResult, { status: "verified" }>;

// The same for a resident's profile and their RBI record, or null if either can't be matched.
export function getResidentIdentityKey(person: {
  email: string | null;
  firstName?: string | null;
  lastName?: string | null;
}): string | null {
  const parts = [normalizeEmail(person.email), normalizeName(person.firstName), normalizeName(person.lastName)];
  return parts.every(Boolean) ? JSON.stringify(parts) : null;
}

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

  const record = records.find(
    (record) =>
      normalizeName(record.firstName) === normalizedFirstName &&
      normalizeName(record.lastName) === normalizedLastName,
  );

  return record ? { status: "verified", record } : { status: "name_mismatch" };
}
