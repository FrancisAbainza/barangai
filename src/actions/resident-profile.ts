"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { db } from "@/db/config";
import {
  residentProfilesTable,
  type ResidentProfile,
} from "@/db/schema";
import { eq } from "drizzle-orm";
import { getAuthRole } from "@/lib/auth";
import {
  residentProfileFormSchema,
  type ResidentProfileFormValues,
  residentIdUpdateSchema,
  residentNameSchema,
  type ResidentIdUpdateFormValues,
} from "@/schemas/resident-profile-schema";
import {
  adminProfileFormSchema,
  type AdminProfileFormValues,
} from "@/schemas/admin-profile-schema";
import type { MediaItem } from "@/components/file-uploader";
import { getPrimaryEmail } from "@/lib/clerk-users";
import {
  verifyResidentIdentityAgainstRBIM,
  type ResidentIdentityCheckResult,
} from "@/lib/rbim-identity";
import { assertOwnUploads } from "@/lib/submission-files";
import { checkValidIdPhoto, type ValidIdRejection } from "@/lib/valid-id-check";

type SaveResidentProfileInput = Omit<ResidentProfileFormValues, "validIdFront" | "validIdBack"> & {
  validIdFront: Omit<MediaItem, "file">[];
  validIdBack: Omit<MediaItem, "file">[];
};

type UpdateResidentIdInput = Omit<ResidentIdUpdateFormValues, "validIdFront" | "validIdBack"> & {
  validIdFront: Omit<MediaItem, "file">[];
  validIdBack: Omit<MediaItem, "file">[];
};

export async function checkResidentCredentialsInRBIM(
  data: Pick<ResidentProfileFormValues, "firstName" | "lastName">,
): Promise<ResidentIdentityCheckResult> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const names = residentNameSchema.parse(data);
  const email = await getPrimaryEmail(userId);

  const verification = await verifyResidentIdentityAgainstRBIM({
    email,
    firstName: names.firstName,
    lastName: names.lastName,
  });
  return { status: verification.status };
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

// Residents can use the portal only while their profile is Verified. Admins always can.
export async function hasPortalAccess(): Promise<boolean> {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) return false;
  if (isAdmin) return true;

  const [profile] = await db
    .select({ status: residentProfilesTable.status })
    .from(residentProfilesTable)
    .where(eq(residentProfilesTable.userId, userId));

  return profile?.status === "Verified";
}

export async function saveResidentProfile(data: SaveResidentProfileInput) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const validatedData = residentProfileFormSchema.parse(data);
  const [saved] = await db
    .select({ validIdFront: residentProfilesTable.validIdFront, validIdBack: residentProfilesTable.validIdBack })
    .from(residentProfilesTable)
    .where(eq(residentProfilesTable.userId, userId));
  assertOwnUploads(validatedData.validIdFront, "profile/valid-id", userId, saved?.validIdFront);
  assertOwnUploads(validatedData.validIdBack ?? [], "profile/valid-id", userId, saved?.validIdBack);

  const email = await getPrimaryEmail(userId);
  const verification = await verifyResidentIdentityAgainstRBIM({
    email,
    firstName: validatedData.firstName,
    lastName: validatedData.lastName,
  });
  if (verification.status !== "verified") return verification;

  const idCheck = await checkValidIdPhoto({
    photo: validatedData.validIdFront[0],
    idType: validatedData.validIdType,
    firstName: validatedData.firstName,
    lastName: validatedData.lastName,
    dateOfBirth: verification.record.dateOfBirth,
  });
  if (idCheck.status !== "valid") return idCheck;

  const client = await clerkClient();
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

export async function updateResidentId(
  targetUserId: string,
  data: UpdateResidentIdInput,
): Promise<{ status: "updated" } | ValidIdRejection> {
  const { userId: authUserId } = await auth();
  if (!authUserId) throw new Error("Unauthorized");
  if (authUserId !== targetUserId) throw new Error("Forbidden");

  const validatedData = residentIdUpdateSchema.parse(data);
  const [profile] = await db
    .select({
      firstName: residentProfilesTable.firstName,
      lastName: residentProfilesTable.lastName,
      dateOfBirth: residentProfilesTable.dateOfBirth,
      validIdFront: residentProfilesTable.validIdFront,
      validIdBack: residentProfilesTable.validIdBack,
    })
    .from(residentProfilesTable)
    .where(eq(residentProfilesTable.userId, targetUserId));
  if (!profile) throw new Error("Resident profile not found");
  assertOwnUploads(validatedData.validIdFront, "profile/valid-id", targetUserId, profile.validIdFront);
  assertOwnUploads(validatedData.validIdBack ?? [], "profile/valid-id", targetUserId, profile.validIdBack);

  const idCheck = await checkValidIdPhoto({
    photo: validatedData.validIdFront[0],
    idType: validatedData.validIdType,
    firstName: profile.firstName ?? "",
    lastName: profile.lastName ?? "",
    dateOfBirth: profile.dateOfBirth,
  });
  if (idCheck.status !== "valid") return idCheck;

  await db
    .update(residentProfilesTable)
    .set({
      validIdType: validatedData.validIdType,
      validIdFront: validatedData.validIdFront,
      validIdBack: validatedData.validIdBack ?? [],
      updatedAt: new Date(),
    })
    .where(eq(residentProfilesTable.userId, targetUserId));

  return { status: "updated" };
}

export async function updateAdminProfile(data: AdminProfileFormValues) {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  if (!isAdmin) throw new Error("Forbidden");

  const { firstName, lastName } = adminProfileFormSchema.parse(data);
  const client = await clerkClient();
  await client.users.updateUser(userId, { firstName, lastName });
}
