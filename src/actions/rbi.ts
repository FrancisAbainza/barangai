"use server";

import { DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { eq, ne } from "drizzle-orm";
import { db } from "@/db/config";
import {
  rbiRecordsTable,
  rbiRegistryTable,
  residentProfilesTable,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { getUserDisplayInfo } from "@/lib/clerk-users";
import { logAudit } from "@/lib/audit";
import { getResidentIdentityKey } from "@/lib/rbi-identity";
import { bucket, r2 } from "@/lib/r2";
import { parseRbiWorkbook } from "@/lib/excel/rbi";

// Postgres allows 65,535 parameters per query, and each record uses one per column.
const RBI_INSERT_CHUNK_SIZE = 1_000;
const PROFILE_UPDATE_CHUNK_SIZE = 100;

export type RBIDocumentInfo = {
  fileKey: string;
  fileName: string;
  uploadedByName: string;
  uploadedAt: Date;
};

function assertRBIKey(key: string) {
  if (!key.startsWith("rbi-registry/") || key.split("/").includes("..")) {
    throw new Error("Invalid RBI file.");
  }
}

// Reads the uploaded workbook from R2 instead of taking its records from the browser, since a whole
// barangay's records are too large for a server action's request.
export async function saveRBIRecords(key: string) {
  await requireAdmin();
  assertRBIKey(key);

  const file = await r2.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!file.Body) throw new Error("The RBI file is empty.");
  const records = await parseRbiWorkbook(await file.Body.transformToByteArray());

  const insertStatements = [];
  for (let i = 0; i < records.length; i += RBI_INSERT_CHUNK_SIZE) {
    insertStatements.push(
      db.insert(rbiRecordsTable).values(records.slice(i, i + RBI_INSERT_CHUNK_SIZE)),
    );
  }

  await db.batch([db.delete(rbiRecordsTable), ...insertStatements]);

  const residentProfiles = await db
    .select()
    .from(residentProfilesTable)
    .where(ne(residentProfilesTable.status, "Deleted"));

  // The first of any duplicate rows, as in verifyResidentIdentityAgainstRBI.
  const recordsByIdentity = new Map<string, (typeof records)[number]>();
  for (const record of records) {
    const key = getResidentIdentityKey(record);
    if (key && !recordsByIdentity.has(key)) recordsByIdentity.set(key, record);
  }

  const profileUpdates = residentProfiles.flatMap((profile) => {
    const key = getResidentIdentityKey(profile);
    const record = key ? recordsByIdentity.get(key) : undefined;
    if (!record && profile.status === "Unverified") return [];
    return db
      .update(residentProfilesTable)
      .set({ ...record, status: record ? "Verified" : "Unverified", updatedAt: new Date() })
      .where(eq(residentProfilesTable.userId, profile.userId));
  });
  for (let i = 0; i < profileUpdates.length; i += PROFILE_UPDATE_CHUNK_SIZE) {
    const [first, ...rest] = profileUpdates.slice(i, i + PROFILE_UPDATE_CHUNK_SIZE);
    await db.batch([first, ...rest]);
  }

  return { inserted: records.length };
}

export async function getRBIDocument(): Promise<RBIDocumentInfo | null> {
  await requireAdmin();

  const [document] = await db
    .select({
      fileKey: rbiRegistryTable.fileKey,
      fileName: rbiRegistryTable.fileName,
      uploadedBy: rbiRegistryTable.uploadedBy,
      uploadedAt: rbiRegistryTable.uploadedAt,
    })
    .from(rbiRegistryTable)
    .where(eq(rbiRegistryTable.id, 1));

  if (!document) return null;

  const uploader = await getUserDisplayInfo(document.uploadedBy);
  return {
    fileKey: document.fileKey,
    fileName: document.fileName,
    uploadedByName: uploader.fullName,
    uploadedAt: document.uploadedAt,
  };
}

export async function replaceRBIDocument({ key, fileName }: { key: string; fileName: string }) {
  const userId = await requireAdmin();

  assertRBIKey(key);

  const [current] = await db
    .select({ fileKey: rbiRegistryTable.fileKey, fileName: rbiRegistryTable.fileName })
    .from(rbiRegistryTable)
    .where(eq(rbiRegistryTable.id, 1));
  const uploadedAt = new Date();

  await db
    .insert(rbiRegistryTable)
    .values({
      id: 1,
      fileKey: key,
      fileName,
      uploadedBy: userId,
      uploadedAt,
    })
    .onConflictDoUpdate({
      target: rbiRegistryTable.id,
      set: {
        fileKey: key,
        fileName,
        uploadedBy: userId,
        uploadedAt,
      },
    });

  if (current?.fileKey && current.fileKey !== key) {
    try {
      await r2.send(new DeleteObjectCommand({ Bucket: bucket, Key: current.fileKey }));
    } catch (error) {
      console.error("Failed to delete replaced RBI file:", error);
    }
  }

  await logAudit({
    action: current?.fileKey ? "updated" : "created",
    entityType: "barangay-settings",
    entityId: 1,
    summary: `${current?.fileKey ? "Replaced" : "Uploaded"} the RBI registry`,
    changes: [{ label: "RBI Registry", from: current?.fileName ?? null, to: fileName }],
  });
}
