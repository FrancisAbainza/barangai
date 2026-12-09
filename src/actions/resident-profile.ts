"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { db } from "@/db/config";
import {
  rbimRecordsTable,
  residentProfilesTable,
  type ResidentProfile,
} from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { getAuthRole } from "@/lib/auth";
import {
  residentProfileFormSchema,
  type ResidentProfileFormValues,
} from "@/schemas/resident-profile-schema";
import {
  adminProfileFormSchema,
  type AdminProfileFormValues,
} from "@/schemas/admin-profile-schema";
import type { MediaItem } from "@/components/file-uploader";
import { normalizeEmail, normalizeName } from "@/lib/normalization";

type SaveResidentProfileInput = Omit<ResidentProfileFormValues, "validIdFront" | "validIdBack"> & {
  validIdFront: Omit<MediaItem, "file">[];
  validIdBack: Omit<MediaItem, "file">[];
};

type ResidentIdentityCheckResult =
  | { status: "verified" }
  | { status: "email_not_found" }
  | { status: "name_mismatch" };

type ResidentIdentityLookupResult =
  | { status: "verified"; record: typeof rbimRecordsTable.$inferSelect }
  | Exclude<ResidentIdentityCheckResult, { status: "verified" }>;

async function getPrimaryEmail(userId: string) {
  const client = await clerkClient();
  const clerkUser = await client.users.getUser(userId);
  const email =
    clerkUser.emailAddresses.find((address) => address.id === clerkUser.primaryEmailAddressId)
      ?.emailAddress.trim() ?? null;

  return { client, email };
}

async function findResidentRecordInRBIM({
  email,
  firstName,
  lastName,
}: {
  email: string | null;
  firstName: string;
  lastName: string;
}): Promise<ResidentIdentityLookupResult> {
  if (!email) return { status: "email_not_found" };

  const normalizedFirstName = normalizeName(firstName);
  const normalizedLastName = normalizeName(lastName);
  if (!normalizedFirstName || !normalizedLastName) {
    return { status: "name_mismatch" };
  }

  const records = await db
    .select()
    .from(rbimRecordsTable)
    .where(eq(sql`lower(trim(${rbimRecordsTable.email}))`, normalizeEmail(email)));

  if (records.length === 0) return { status: "email_not_found" };

  const record = records.find(
    (record) =>
      normalizeName(record.firstName) === normalizedFirstName &&
      normalizeName(record.lastName) === normalizedLastName,
  );

  return record ? { status: "verified", record } : { status: "name_mismatch" };
}

export async function verifyResidentIdentityAgainstRBIM({
  email,
  firstName,
  lastName,
}: {
  email: string | null;
  firstName: string;
  lastName: string;
}): Promise<ResidentIdentityCheckResult> {
  const result = await findResidentRecordInRBIM({ email, firstName, lastName });
  return { status: result.status };
}

export async function checkResidentCredentialsInRBIM(
  data: Pick<ResidentProfileFormValues, "firstName" | "lastName">,
): Promise<ResidentIdentityCheckResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const names = residentProfileFormSchema.pick({ firstName: true, lastName: true }).parse(data);
  const { email } = await getPrimaryEmail(userId);

  return verifyResidentIdentityAgainstRBIM({
    email,
    firstName: names.firstName,
    lastName: names.lastName,
  });
}

// A profile holds the resident's RBIM data and valid ID, so only they and admins can read it.
export async function getResidentProfile(userId: string): Promise<ResidentProfile | null> {
  const { userId: authUserId, isAdmin } = await getAuthRole();
  if (!authUserId) throw new Error("Unauthorized");
  if (authUserId !== userId && !isAdmin) throw new Error("Forbidden");

  const [profile] = await db
    .select()
    .from(residentProfilesTable)
    .where(eq(residentProfilesTable.userId, userId));

  return profile ?? null;
}

export async function saveResidentProfile(data: SaveResidentProfileInput) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const validatedData = residentProfileFormSchema.parse(data);
  const { client, email } = await getPrimaryEmail(userId);
  const verification = await findResidentRecordInRBIM({
    email,
    firstName: validatedData.firstName,
    lastName: validatedData.lastName,
  });
  if (verification.status !== "verified") return verification;

  await client.users.updateUser(userId, {
    firstName: validatedData.firstName,
    lastName: validatedData.lastName,
  });

  const values = {
    ...verification.record,
    status: "Verified" as const,
    validIdType: validatedData.validIdType,
    validIdFront: validatedData.validIdFront,
    validIdBack: validatedData.validIdBack,
    updatedAt: new Date(),
  };

  await db
    .insert(residentProfilesTable)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: residentProfilesTable.userId, set: values });

  return { status: verification.status };
}

export async function updateAdminProfile(data: AdminProfileFormValues) {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  if (!isAdmin) throw new Error("Forbidden");

  const { firstName, lastName } = adminProfileFormSchema.parse(data);
  const client = await clerkClient();
  await client.users.updateUser(userId, { firstName, lastName });
}
