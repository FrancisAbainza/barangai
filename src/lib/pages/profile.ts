import { clerkClient } from "@clerk/nextjs/server";
import type { User } from "@clerk/nextjs/server";
import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db/config";
import { userSnapshotsTable, type UserSnapshot } from "@/db/schema";

export type DeletedUserSnapshot = Pick<UserSnapshot, "fullName" | "email" | "role">;

export type ProfileHeaderUser =
  | { kind: "clerk"; user: User }
  | { kind: "snapshot"; user: DeletedUserSnapshot }
  | { kind: "missing" };

export async function getProfileHeaderUser(userId: string): Promise<ProfileHeaderUser> {
  const client = await clerkClient();
  const { data: users } = await client.users.getUserList({ userId: [userId] });
  const clerkUser = users[0];

  if (clerkUser) return { kind: "clerk", user: clerkUser };

  const [snapshot] = await db
    .select({
      fullName: userSnapshotsTable.fullName,
      email: userSnapshotsTable.email,
      role: userSnapshotsTable.role,
    })
    .from(userSnapshotsTable)
    .where(and(eq(userSnapshotsTable.userId, userId), isNotNull(userSnapshotsTable.deletedAt)));

  return snapshot ? { kind: "snapshot", user: snapshot } : { kind: "missing" };
}
