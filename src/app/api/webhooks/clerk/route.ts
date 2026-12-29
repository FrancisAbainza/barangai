import { verifyWebhook } from "@clerk/nextjs/webhooks";
import type { UserJSON } from "@clerk/backend";
import type { NextRequest } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db/config";
import {
  pushSubscriptionsTable,
  residentProfilesTable,
  userSnapshotsTable,
} from "@/db/schema";
import { getPrimaryEmail } from "@/lib/clerk-users";
import { releaseSubmissions } from "@/lib/release-submissions";
import { isAdminRole } from "@/lib/roles";
import { verifyResidentIdentityAgainstRBIM } from "@/lib/rbim-identity";

function extractFullName(user: Pick<UserJSON, "first_name" | "last_name" | "username">) {
  return [user.first_name, user.last_name].filter(Boolean).join(" ") || user.username || "Unknown";
}

export async function POST(req: NextRequest) {
  let event;
  try {
    event = await verifyWebhook(req);
  } catch (error) {
    console.error("Clerk webhook verification failed:", error);
    return new Response("Webhook verification failed", { status: 400 });
  }

  if (event.type === "user.created" || event.type === "user.updated") {
    const user = event.data;
    const role = (user.public_metadata?.role as string | undefined) ?? null;
    const email = await getPrimaryEmail(user.id);
    const values = {
      fullName: extractFullName(user),
      email: email ?? "—",
      role,
      joinedAt: new Date(user.created_at),
      updatedAt: new Date(),
    };

    await db
      .insert(userSnapshotsTable)
      .values({ userId: user.id, ...values })
      .onConflictDoUpdate({ target: userSnapshotsTable.userId, set: values });

    if (event.type === "user.updated" && !isAdminRole(role)) {
      const verification = await verifyResidentIdentityAgainstRBIM({
        email,
        firstName: user.first_name ?? "",
        lastName: user.last_name ?? "",
      });
      const matchingRecord = verification.status === "verified" ? verification.record : undefined;
      const profileCondition = and(
        eq(residentProfilesTable.userId, user.id),
        ne(residentProfilesTable.status, "Deleted"),
      );

      // Relatives can share an email, so a new name that matches someone with another birthdate needs a
      // new ID check. It's compared in the updates because saveResidentProfile, which also changes the
      // Clerk name, can save the profile while this runs.
      const isSamePerson = matchingRecord
        ? sql`${residentProfilesTable.dateOfBirth} is not distinct from ${matchingRecord.dateOfBirth}::date`
        : sql`false`;
      await db.batch([
        db
          .update(residentProfilesTable)
          .set({ status: "Unverified", updatedAt: new Date() })
          .where(and(profileCondition, sql`not (${isSamePerson})`)),
        db
          .update(residentProfilesTable)
          .set({ ...matchingRecord, status: "Verified", updatedAt: new Date() })
          .where(and(profileCondition, isSamePerson)),
      ]);
    }
  }

  if (event.type === "user.deleted") {
    const userId = event.data.id;
    if (userId) {
      const now = new Date();

      await db
        .update(userSnapshotsTable)
        .set({ deletedAt: now })
        .where(eq(userSnapshotsTable.userId, userId));

      await db
        .update(residentProfilesTable)
        .set({ status: "Deleted", updatedAt: now })
        .where(eq(residentProfilesTable.userId, userId));

      await releaseSubmissions(userId);

      // Their submissions outlive the account, so a later status change would still reach their phones.
      await db.delete(pushSubscriptionsTable).where(eq(pushSubscriptionsTable.userId, userId));
    }
  }

  return new Response("OK", { status: 200 });
}
