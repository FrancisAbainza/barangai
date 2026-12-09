import { verifyWebhook } from "@clerk/nextjs/webhooks";
import type { UserJSON } from "@clerk/backend";
import type { NextRequest } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db/config";
import {
  pushSubscriptionsTable,
  rbimRecordsTable,
  residentProfilesTable,
  userSnapshotsTable,
} from "@/db/schema";
import { normalizeEmail, normalizeName } from "@/lib/normalization";
import { isAdminRole } from "@/lib/roles";

function extractFullName(user: Pick<UserJSON, "first_name" | "last_name" | "username">) {
  return [user.first_name, user.last_name].filter(Boolean).join(" ") || user.username || "Unknown";
}

function extractEmail(
  user: Pick<UserJSON, "email_addresses" | "primary_email_address_id">,
): string | null {
  return user.email_addresses.find((e) => e.id === user.primary_email_address_id)?.email_address ?? null;
}

async function findMatchingRBIMRecord(
  email: string | null,
  firstName: string | null,
  lastName: string | null,
) {
  if (!email) return undefined;

  const [record] = await db
    .select()
    .from(rbimRecordsTable)
    .where(and(
      eq(
        sql`lower(trim(${rbimRecordsTable.email}))`,
        normalizeEmail(email),
      ),
      eq(
        sql`lower(regexp_replace(trim(coalesce(${rbimRecordsTable.firstName}, '')), '[[:space:]]+', ' ', 'g'))`,
        normalizeName(firstName),
      ),
      eq(
        sql`lower(regexp_replace(trim(coalesce(${rbimRecordsTable.lastName}, '')), '[[:space:]]+', ' ', 'g'))`,
        normalizeName(lastName),
      ),
    ))
    .limit(1);

  if (!record?.email) return undefined;
  return { ...record, email: record.email };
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
    const email = extractEmail(user);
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
      const matchingRecord = await findMatchingRBIMRecord(
        email,
        user.first_name,
        user.last_name,
      );
      const profileCondition = and(
        eq(residentProfilesTable.userId, user.id),
        ne(residentProfilesTable.status, "Deleted"),
      );

      await db
        .update(residentProfilesTable)
        .set({
          ...(matchingRecord ?? {}),
          status: matchingRecord ? "Verified" : "Unverified",
          updatedAt: new Date(),
        })
        .where(profileCondition);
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

      // Their submissions outlive the account, so a later status change would still reach their phones.
      await db.delete(pushSubscriptionsTable).where(eq(pushSubscriptionsTable.userId, userId));
    }
  }

  return new Response("OK", { status: 200 });
}
