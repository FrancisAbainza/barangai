"use server";

import { clerkClient } from "@clerk/nextjs/server";
import type { User } from "@clerk/nextjs/server";
import { DeleteObjectsCommand } from "@aws-sdk/client-s3";
import { and, desc, eq, ilike, inArray, isNotNull, or } from "drizzle-orm";
import { db } from "@/db/config";
import {
  businessesTable,
  complaintFollowersTable,
  complaintsTable,
  courtReservationsTable,
  documentRequestsTable,
  newsCommentsTable,
  newsReactionsTable,
  newsTable,
  notificationsTable,
  pushSubscriptionsTable,
  residentProfilesTable,
  type ResidentProfile,
  transparencyProjectCommentsTable,
  transparencyProjectReactionsTable,
  transparencyProjectsTable,
  userPreferencesTable,
  userSnapshotsTable,
} from "@/db/schema";
import { getAuthRole, requireAdmin, requireSuperAdmin } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { getUserDisplayInfo } from "@/lib/clerk-users";
import { releaseSubmissions } from "@/lib/release-submissions";
import { isAdminRole, roleLabel } from "@/lib/roles";
import { bucket, r2 } from "@/lib/r2";
import type { MediaItem } from "@/components/file-uploader";

const USERS_PAGE_SIZE = 20;
// Clerk can't filter by role, profile status, or ban state, so those filters scan
// raw batches in `createdAt` order until a full page of matches is collected.
const ROLE_SCAN_BATCH_SIZE = 50;
type ProfileStatus = Exclude<ResidentProfile["status"], "Deleted">;

const getRole = (user: User) =>
  (user.publicMetadata?.role as string | undefined) ?? "resident";

export type ManagedUser = {
  id: string;
  fullName: string;
  email: string;
  imageUrl: string;
  role: string;
  residentProfileStatus: ResidentProfile["status"] | null;
  banned: boolean;
  createdAt: number;
  lastSignInAt: number | null;
};

export type UsersPage = {
  items: ManagedUser[];
  nextOffset: number | null;
};

async function getResidentProfileStatusById(
  userId: string
): Promise<ResidentProfile["status"]> {
  const [profile] = await db
    .select({ status: residentProfilesTable.status })
    .from(residentProfilesTable)
    .where(eq(residentProfilesTable.userId, userId))
    .limit(1);

  return profile?.status ?? "Unverified";
}

async function filterByProfileStatus(users: User[], status: ProfileStatus) {
  const residents = users.filter((user) => getRole(user) === "resident");
  if (residents.length === 0) return [];

  const profiles = await db
    .select({
      userId: residentProfilesTable.userId,
      status: residentProfilesTable.status,
    })
    .from(residentProfilesTable)
    .where(inArray(
      residentProfilesTable.userId,
      residents.map((user) => user.id)
    ));
  const statuses = new Map(profiles.map((profile) => [profile.userId, profile.status]));

  return residents.filter(
    (user) => (statuses.get(user.id) ?? "Unverified") === status
  );
}

async function toManagedUser(
  user: User,
  residentProfileStatus?: ProfileStatus
): Promise<ManagedUser> {
  const role = getRole(user);

  return {
    id: user.id,
    fullName:
      [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.username ||
      "Unknown",
    email:
      user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)
        ?.emailAddress ??
      user.emailAddresses[0]?.emailAddress ??
      "—",
    imageUrl: user.imageUrl,
    role,
    residentProfileStatus:
      role === "resident"
        ? residentProfileStatus ?? (await getResidentProfileStatusById(user.id))
        : null,
    banned: user.banned,
    createdAt: user.createdAt,
    lastSignInAt: user.lastSignInAt,
  };
}

export async function getUsers({
  offset = 0,
  search,
  role,
  residentProfileStatus,
  banned,
}: {
  offset?: number;
  search?: string;
  role?: string;
  residentProfileStatus?: ProfileStatus | "all";
  banned?: boolean;
} = {}): Promise<UsersPage> {
  await requireAdmin();
  const client = await clerkClient();
  const query = search?.trim() || undefined;
  const roleFilter = role === "all" ? undefined : role;
  const statusFilter =
    residentProfileStatus === "all" ? undefined : residentProfileStatus;
  const needsScan = Boolean(roleFilter || statusFilter) || banned !== undefined;
  const limit = needsScan ? ROLE_SCAN_BATCH_SIZE : USERS_PAGE_SIZE;

  const matchingUsers: User[] = [];
  let cursor = offset;
  let nextOffset: number | null = null;

  while (true) {
    const { data: users, totalCount } = await client.users.getUserList({
      limit,
      offset: cursor,
      orderBy: "-created_at",
      query,
    });

    let found = users.filter(
      (user) =>
        (!roleFilter || getRole(user) === roleFilter) &&
        (banned === undefined || user.banned === banned)
    );
    if (statusFilter) found = await filterByProfileStatus(found, statusFilter);

    const taken = found.slice(0, USERS_PAGE_SIZE - matchingUsers.length);
    matchingUsers.push(...taken);

    if (matchingUsers.length === USERS_PAGE_SIZE) {
      const lastUser = taken[taken.length - 1];
      const end = cursor + users.indexOf(lastUser) + 1;
      if (end < totalCount) nextOffset = end;
      break;
    }

    cursor += users.length;
    if (users.length === 0 || cursor >= totalCount) {
      break;
    }
  }

  return {
    items: await Promise.all(
      matchingUsers.map((user) => toManagedUser(user, statusFilter))
    ),
    nextOffset,
  };
}

// Clerk's Backend API caps list requests at 500 per page, so counting by role
// (not a queryable field) means scanning every user in batches of this size.
const STATS_SCAN_BATCH_SIZE = 500;

export type UserStats = {
  residents: number;
  admins: number;
};

export async function getUserStats(): Promise<UserStats> {
  await requireAdmin();

  const client = await clerkClient();
  let residents = 0;
  let admins = 0;
  let cursor = 0;

  while (true) {
    const { data: users, totalCount } = await client.users.getUserList({
      limit: STATS_SCAN_BATCH_SIZE,
      offset: cursor,
    });

    for (const user of users) {
      const role = (user.publicMetadata?.role as string | undefined) ?? "resident";
      if (role === "admin" || role === "superadmin") {
        admins++;
      } else {
        residents++;
      }
    }

    cursor += users.length;
    if (users.length === 0 || cursor >= totalCount) break;
  }

  return { residents, admins };
}

export async function updateUserRole(userId: string, role: "admin" | "superadmin" | null) {
  const authUserId = await requireSuperAdmin();
  if (authUserId === userId) throw new Error("You cannot change your own role.");

  const target = await getUserDisplayInfo(userId);
  const client = await clerkClient();
  // Residents have no `role` key at all, so passing `null` removes it from
  // publicMetadata rather than writing a literal "resident" string.
  await client.users.updateUserMetadata(userId, {
    publicMetadata: { role },
  });
  if (!isAdminRole(role)) await releaseSubmissions(userId);

  // Admins don't have Resident Credentials, so making someone an admin clears theirs,
  // valid ID photos included.
  const [clearedProfile] = isAdminRole(role)
    ? await db
        .delete(residentProfilesTable)
        .where(eq(residentProfilesTable.userId, userId))
        .returning({ validIdFront: residentProfilesTable.validIdFront, validIdBack: residentProfilesTable.validIdBack })
    : [];

  await logAudit({
    action: "role-changed",
    entityType: "user",
    entityId: userId,
    summary:
      `Changed ${target.fullName}'s role from ${roleLabel(target.role)} to ${roleLabel(role)}` +
      (clearedProfile ? " and cleared their Resident Credentials" : ""),
  });

  const keys = clearedProfile ? extractR2Keys([clearedProfile.validIdFront, clearedProfile.validIdBack]) : [];
  if (keys.length > 0) {
    await r2.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: keys.map((Key) => ({ Key })) },
      })
    );
  }
}

export async function setUserBanned(userId: string, banned: boolean) {
  const authUserId = await requireAdmin();
  if (authUserId === userId) throw new Error("You cannot ban your own account.");

  const client = await clerkClient();
  const { isSuperAdmin } = await getAuthRole();
  const target = await getUserDisplayInfo(userId);
  if (!isSuperAdmin && isAdminRole(target.role)) {
    throw new Error("Only a Super Admin can ban or unban an admin.");
  }

  if (banned) {
    await client.users.banUser(userId);
    await releaseSubmissions(userId);
  } else {
    await client.users.unbanUser(userId);
  }

  await logAudit({
    action: banned ? "banned" : "unbanned",
    entityType: "user",
    entityId: userId,
    summary: `${banned ? "Banned" : "Unbanned"} ${target.fullName} (${target.email})`,
  });
}

export async function deleteUser(userId: string) {
  const authUserId = await requireSuperAdmin();
  if (authUserId === userId) throw new Error("You cannot delete your own account.");

  const target = await getUserDisplayInfo(userId);
  const client = await clerkClient();
  await client.users.deleteUser(userId);

  await logAudit({
    action: "deleted",
    entityType: "user",
    entityId: userId,
    summary: `Deleted the account of ${target.fullName} (${target.email})`,
  });
}

const DELETED_USERS_PAGE_SIZE = 20;

export type DeletedManagedUser = {
  userId: string;
  fullName: string;
  email: string;
  role: string | null;
  joinedAt: number;
  deletedAt: number;
};

export type DeletedUsersPage = {
  items: DeletedManagedUser[];
  nextOffset: number | null;
};

export async function getDeletedUsers({
  offset = 0,
  search,
}: {
  offset?: number;
  search?: string;
} = {}): Promise<DeletedUsersPage> {
  await requireAdmin();

  const query = search?.trim();
  const whereClause = and(
    isNotNull(userSnapshotsTable.deletedAt),
    query
      ? or(ilike(userSnapshotsTable.fullName, `%${query}%`), ilike(userSnapshotsTable.email, `%${query}%`))
      : undefined
  );

  const rows = await db
    .select()
    .from(userSnapshotsTable)
    .where(whereClause)
    .orderBy(desc(userSnapshotsTable.deletedAt))
    .limit(DELETED_USERS_PAGE_SIZE + 1)
    .offset(offset);

  const hasMore = rows.length > DELETED_USERS_PAGE_SIZE;
  const items = rows.slice(0, DELETED_USERS_PAGE_SIZE).map((row) => ({
    userId: row.userId,
    fullName: row.fullName,
    email: row.email,
    role: row.role,
    joinedAt: row.joinedAt.getTime(),
    deletedAt: row.deletedAt!.getTime(),
  }));

  return { items, nextOffset: hasMore ? offset + DELETED_USERS_PAGE_SIZE : null };
}

type MediaGroup = Omit<MediaItem, "file">[] | null | undefined;

function extractR2Keys(groups: MediaGroup[]): string[] {
  const keys: string[] = [];
  for (const group of groups) {
    for (const item of group ?? []) {
      if (item.key) keys.push(item.key);
    }
  }
  return keys;
}

export async function deleteAllUserData(userId: string) {
  await requireSuperAdmin();

  const client = await clerkClient();
  const { totalCount } = await client.users.getUserList({ userId: [userId], limit: 1 });
  if (totalCount > 0) throw new Error("Delete the user's account first.");

  // Read before its snapshot row is deleted below, for the audit log.
  const [snapshot] = await db
    .select({ fullName: userSnapshotsTable.fullName, email: userSnapshotsTable.email })
    .from(userSnapshotsTable)
    .where(eq(userSnapshotsTable.userId, userId));

  const [news, documentRequests, complaints, transparencyProjects, businesses, courtReservations, residentProfile] =
    await Promise.all([
      db
        .select({ media: newsTable.media, attachments: newsTable.attachments })
        .from(newsTable)
        .where(eq(newsTable.authorId, userId)),
      db
        .select({
          paymentReceipt: documentRequestsTable.paymentReceipt,
          supportingDocuments: documentRequestsTable.supportingDocuments,
          proofOfEligibility: documentRequestsTable.proofOfEligibility,
          pickupAttachments: documentRequestsTable.pickupAttachments,
          rejectionAttachments: documentRequestsTable.rejectionAttachments,
          excessRefund: documentRequestsTable.excessRefund,
        })
        .from(documentRequestsTable)
        .where(eq(documentRequestsTable.requesterId, userId)),
      db
        .select({
          evidence: complaintsTable.evidence,
          resolutionAttachments: complaintsTable.resolutionAttachments,
          dismissalAttachments: complaintsTable.dismissalAttachments,
        })
        .from(complaintsTable)
        .where(eq(complaintsTable.complainantId, userId)),
      db
        .select({ media: transparencyProjectsTable.media, attachments: transparencyProjectsTable.attachments })
        .from(transparencyProjectsTable)
        .where(eq(transparencyProjectsTable.authorId, userId)),
      db
        .select({
          photos: businessesTable.photos,
          permit: businessesTable.permit,
          rejectionAttachments: businessesTable.rejectionAttachments,
        })
        .from(businessesTable)
        .where(eq(businessesTable.ownerId, userId)),
      db
        .select({
          gcashPayment: courtReservationsTable.gcashPayment,
          rejectionAttachments: courtReservationsTable.rejectionAttachments,
          refundReceipt: courtReservationsTable.refundReceipt,
          excessRefund: courtReservationsTable.excessRefund,
        })
        .from(courtReservationsTable)
        .where(eq(courtReservationsTable.requesterId, userId)),
      db
        .select({ validIdFront: residentProfilesTable.validIdFront, validIdBack: residentProfilesTable.validIdBack })
        .from(residentProfilesTable)
        .where(eq(residentProfilesTable.userId, userId)),
    ]);

  const keys = extractR2Keys([
    ...news.flatMap((row) => [row.media, row.attachments]),
    ...documentRequests.flatMap((row) => [
      row.paymentReceipt,
      row.supportingDocuments,
      row.proofOfEligibility,
      row.pickupAttachments,
      row.rejectionAttachments,
      row.excessRefund?.receipt ?? [],
    ]),
    ...complaints.flatMap((row) => [row.evidence, row.resolutionAttachments, row.dismissalAttachments]),
    ...transparencyProjects.flatMap((row) => [row.media, row.attachments]),
    ...businesses.flatMap((row) => [row.photos, row.permit, row.rejectionAttachments]),
    ...courtReservations.flatMap((row) => [
      row.gcashPayment,
      row.rejectionAttachments,
      row.refundReceipt,
      row.excessRefund?.receipt ?? [],
    ]),
    ...residentProfile.flatMap((row) => [row.validIdFront, row.validIdBack]),
  ]);

  await Promise.all([
    db.delete(newsTable).where(eq(newsTable.authorId, userId)),
    db.delete(newsReactionsTable).where(eq(newsReactionsTable.userId, userId)),
    db.delete(newsCommentsTable).where(eq(newsCommentsTable.userId, userId)),
    db.delete(residentProfilesTable).where(eq(residentProfilesTable.userId, userId)),
    db.delete(documentRequestsTable).where(eq(documentRequestsTable.requesterId, userId)),
    db.delete(complaintsTable).where(eq(complaintsTable.complainantId, userId)),
    db.delete(complaintFollowersTable).where(eq(complaintFollowersTable.userId, userId)),
    db.delete(transparencyProjectsTable).where(eq(transparencyProjectsTable.authorId, userId)),
    db.delete(transparencyProjectReactionsTable).where(eq(transparencyProjectReactionsTable.userId, userId)),
    db.delete(transparencyProjectCommentsTable).where(eq(transparencyProjectCommentsTable.userId, userId)),
    db.delete(businessesTable).where(eq(businessesTable.ownerId, userId)),
    db.delete(courtReservationsTable).where(eq(courtReservationsTable.requesterId, userId)),
    db.delete(notificationsTable).where(eq(notificationsTable.userId, userId)),
    db.delete(pushSubscriptionsTable).where(eq(pushSubscriptionsTable.userId, userId)),
    db.delete(userPreferencesTable).where(eq(userPreferencesTable.userId, userId)),
    db.delete(userSnapshotsTable).where(eq(userSnapshotsTable.userId, userId)),
  ]);

  await logAudit({
    action: "data-deleted",
    entityType: "user",
    entityId: userId,
    summary: snapshot
      ? `Deleted all data of ${snapshot.fullName} (${snapshot.email})`
      : "Deleted all data of a deleted user",
  });

  // R2 has no cascading delete, so orphaned objects are cleaned up last, after the
  // rows referencing them are gone; a failure here just leaves unreferenced objects
  // in the bucket rather than dangling DB references.
  for (let i = 0; i < keys.length; i += 1000) {
    const batch = keys.slice(i, i + 1000);
    await r2.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: batch.map((Key) => ({ Key })) },
      })
    );
  }
}
