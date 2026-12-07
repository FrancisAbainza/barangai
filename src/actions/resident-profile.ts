"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { db } from "@/db/config";
import { residentProfilesTable, type ResidentProfile } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getAuthRole } from "@/lib/auth";
import type { ResidentProfileFormValues } from "@/schemas/resident-profile-schema";
import {
  adminProfileFormSchema,
  type AdminProfileFormValues,
} from "@/schemas/admin-profile-schema";
import type { MediaItem } from "@/components/file-uploader";

type SaveResidentProfileInput = Omit<ResidentProfileFormValues, "validIdFront" | "validIdBack"> & {
  validIdFront: Omit<MediaItem, "file">[];
  validIdBack: Omit<MediaItem, "file">[];
  status: ResidentProfile["status"];
};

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

  const client = await clerkClient();
  const clerkUser = await client.users.getUser(userId);
  await client.users.updateUser(userId, {
    firstName: data.firstName,
    lastName: data.lastName,
  });

  const values = {
    email:
      clerkUser.emailAddresses.find((email) => email.id === clerkUser.primaryEmailAddressId)
        ?.emailAddress ?? null,
    status: data.status,
    firstName: data.firstName,
    middleName: data.middleName || null,
    lastName: data.lastName,
    birthdate: data.birthdate,
    sex: data.sex,
    civilStatus: data.civilStatus,
    contactNumber: data.contactNumber,
    address: data.address,
    validIdType: data.validIdType,
    validIdFront: data.validIdFront,
    validIdBack: data.validIdBack,
    updatedAt: new Date(),
  };

  await db
    .insert(residentProfilesTable)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: residentProfilesTable.userId, set: values });
}

export async function updateAdminProfile(data: AdminProfileFormValues) {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  if (!isAdmin) throw new Error("Forbidden");

  const { firstName, lastName } = adminProfileFormSchema.parse(data);
  const client = await clerkClient();
  await client.users.updateUser(userId, { firstName, lastName });
}
