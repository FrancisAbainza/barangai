// Server-only — never import in Client Components.
import { clerkClient } from "@clerk/nextjs/server";
import type { User } from "@clerk/nextjs/server";
import { and, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db/config";
import { userSnapshotsTable, walkInResidentsTable } from "@/db/schema";
import { isWalkInId } from "@/lib/walk-in-id";

export type UserDisplayInfo = {
  fullName: string;
  email: string;
  imageUrl: string;
  role: string;
};

export async function getPrimaryEmail(userId: string) {
  const client = await clerkClient();
  const clerkUser = await client.users.getUser(userId);
  const email =
    clerkUser.emailAddresses.find((address) => address.id === clerkUser.primaryEmailAddressId)
      ?.emailAddress.trim() ?? null;

  return email;
}

function toDisplayInfo(user: User): UserDisplayInfo {
  return {
    fullName: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || "Unknown",
    email:
      user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress ??
      user.emailAddresses[0]?.emailAddress ??
      "—",
    imageUrl: user.imageUrl,
    role: (user.publicMetadata?.role as string | undefined) ?? "resident",
  };
}

async function getClerkUsers(userIds: string[]) {
  const client = await clerkClient();
  const { data } = await client.users.getUserList({ userId: userIds, limit: 100 });
  return data;
}

// Author/requester/owner display info (name, email, avatar, role) lives in Clerk, not
// the DB, so every domain action needs the same batch-fetch-and-join-in-memory step.
// Dedupes IDs so repeated authors/requesters across a page cost one Clerk call. Walk-in residents, who have
// no Clerk user, come from their own table.
export async function getUserDisplayInfoMap(userIds: string[]): Promise<Map<string, UserDisplayInfo>> {
  const uniqueIds = [...new Set(userIds)];
  if (uniqueIds.length === 0) return new Map();

  const walkInIds = uniqueIds.filter(isWalkInId);
  const clerkIds = uniqueIds.filter((id) => !isWalkInId(id));

  const [users, walkIns] = await Promise.all([
    // Without any ids, Clerk would return everyone.
    clerkIds.length === 0 ? [] : getClerkUsers(clerkIds),
    walkInIds.length === 0
      ? []
      : db.select().from(walkInResidentsTable).where(inArray(walkInResidentsTable.id, walkInIds)),
  ]);

  const map = new Map(users.map((user) => [user.id, toDisplayInfo(user)]));
  for (const { id, firstName, lastName, extensionName, email } of walkIns) {
    map.set(id, {
      fullName: [firstName, lastName, extensionName].filter(Boolean).join(" "),
      email: email || "—",
      imageUrl: "",
      role: "walk-in",
    });
  }
  const missingIds = uniqueIds.filter((userId) => !map.has(userId));

  if (missingIds.length > 0) {
    const snapshots = await db
      .select({
        userId: userSnapshotsTable.userId,
        fullName: userSnapshotsTable.fullName,
        email: userSnapshotsTable.email,
        role: userSnapshotsTable.role,
      })
      .from(userSnapshotsTable)
      .where(and(inArray(userSnapshotsTable.userId, missingIds), isNotNull(userSnapshotsTable.deletedAt)));
    const snapshotMap = new Map(snapshots.map((snapshot) => [snapshot.userId, snapshot]));

    for (const userId of missingIds) {
      const snapshot = snapshotMap.get(userId);
      map.set(
        userId,
        snapshot
          ? {
              fullName: `${snapshot.fullName} (Deleted)`,
              email: snapshot.email,
              imageUrl: "",
              role: snapshot.role ?? "unknown",
            }
          : { fullName: "Unknown", email: "—", imageUrl: "", role: "unknown" }
      );
    }
  }

  return map;
}

export async function getUserDisplayInfo(userId: string): Promise<UserDisplayInfo> {
  const map = await getUserDisplayInfoMap([userId]);
  return map.get(userId)!;
}
