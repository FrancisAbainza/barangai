"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { db } from "@/db/config";
import { rbimRecordsTable, residentProfilesTable, type ResidentProfile } from "@/db/schema";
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

type SaveResidentProfileInput = Omit<ResidentProfileFormValues, "validIdFront" | "validIdBack"> & {
  validIdFront: Omit<MediaItem, "file">[];
  validIdBack: Omit<MediaItem, "file">[];
};

type ResidentIdentityCheckResult =
  | { status: "verified" }
  | { status: "email_not_found" }
  | { status: "name_mismatch" };

async function getPrimaryEmail(userId: string) {
  const client = await clerkClient();
  const clerkUser = await client.users.getUser(userId);
  const email =
    clerkUser.emailAddresses.find((address) => address.id === clerkUser.primaryEmailAddressId)
      ?.emailAddress.trim() ?? null;

  return { client, email };
}

function normalizeName(value: string | null | undefined) {
  return value?.trim().replace(/\s+/g, " ").toLowerCase() ?? "";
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
  if (!email) return { status: "email_not_found" };

  const records = await db
    .select({
      firstName: rbimRecordsTable.firstName,
      lastName: rbimRecordsTable.lastName,
    })
    .from(rbimRecordsTable)
    .where(sql`lower(trim(${rbimRecordsTable.email})) = ${email.toLowerCase()}`);

  if (records.length === 0) return { status: "email_not_found" };

  const nameMatches = records.some(
    (record) =>
      normalizeName(record.firstName) === normalizeName(firstName) &&
      normalizeName(record.lastName) === normalizeName(lastName),
  );

  return nameMatches ? { status: "verified" } : { status: "name_mismatch" };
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

// A profile holds the resident's contact details and valid ID, so only they and admins can read it.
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
  const verification = await verifyResidentIdentityAgainstRBIM({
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
    email,
    status: "Verified" as const,
    firstName: validatedData.firstName,
    middleName: validatedData.middleName || null,
    lastName: validatedData.lastName,
    birthdate: validatedData.birthdate,
    sex: validatedData.sex,
    civilStatus: validatedData.civilStatus,
    contactNumber: validatedData.contactNumber,
    address: validatedData.address,
    validIdType: validatedData.validIdType,
    validIdFront: validatedData.validIdFront,
    validIdBack: validatedData.validIdBack,
    updatedAt: new Date(),
  };

  await db
    .insert(residentProfilesTable)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: residentProfilesTable.userId, set: values });

  return verification;
}

export async function updateAdminProfile(data: AdminProfileFormValues) {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  if (!isAdmin) throw new Error("Forbidden");

  const { firstName, lastName } = adminProfileFormSchema.parse(data);
  const client = await clerkClient();
  await client.users.updateUser(userId, { firstName, lastName });
}
