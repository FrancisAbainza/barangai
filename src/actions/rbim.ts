"use server";

import { DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { eq, ne } from "drizzle-orm";
import { db } from "@/db/config";
import {
  rbimRecordsTable,
  rbimRegistryTable,
  residentProfilesTable,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { getUserDisplayInfo } from "@/lib/clerk-users";
import { logAudit } from "@/lib/audit";
import { getResidentIdentityKey } from "@/lib/rbim-identity";
import { bucket, r2 } from "@/lib/r2";
import { parseRbimWorkbook } from "@/lib/excel/rbim";

// Postgres allows 65,535 parameters per query, and each record uses one per column.
const RBIM_INSERT_CHUNK_SIZE = 500;
const PROFILE_UPDATE_CHUNK_SIZE = 100;

export type RBIMDocumentInfo = {
  fileKey: string;
  fileName: string;
  uploadedByName: string;
  uploadedAt: Date;
};

function assertRBIMKey(key: string) {
  if (!key.startsWith("rbim-registry/") || key.split("/").includes("..")) {
    throw new Error("Invalid RBIM file.");
  }
}

// Reads the uploaded workbook from R2 instead of taking its records from the browser, since a whole
// barangay's records are too large for a server action's request.
export async function saveRBIMRecords(key: string) {
  await requireAdmin();
  assertRBIMKey(key);

  const file = await r2.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!file.Body) throw new Error("The RBIM file is empty.");
  const records = await parseRbimWorkbook(await file.Body.transformToByteArray());

  const insertStatements = [];
  for (let i = 0; i < records.length; i += RBIM_INSERT_CHUNK_SIZE) {
    insertStatements.push(
      db.insert(rbimRecordsTable).values(records.slice(i, i + RBIM_INSERT_CHUNK_SIZE)),
    );
  }

  await db.batch([db.delete(rbimRecordsTable), ...insertStatements]);

  const residentProfiles = await db
    .select()
    .from(residentProfilesTable)
    .where(ne(residentProfilesTable.status, "Deleted"));

  // The first of any duplicate rows, as in verifyResidentIdentityAgainstRBIM.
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

export async function getRBIMDocument(): Promise<RBIMDocumentInfo | null> {
  await requireAdmin();

  const [document] = await db
    .select({
      fileKey: rbimRegistryTable.fileKey,
      fileName: rbimRegistryTable.fileName,
      uploadedBy: rbimRegistryTable.uploadedBy,
      uploadedAt: rbimRegistryTable.uploadedAt,
    })
    .from(rbimRegistryTable)
    .where(eq(rbimRegistryTable.id, 1));

  if (!document) return null;

  const uploader = await getUserDisplayInfo(document.uploadedBy);
  return {
    fileKey: document.fileKey,
    fileName: document.fileName,
    uploadedByName: uploader.fullName,
    uploadedAt: document.uploadedAt,
  };
}

export async function replaceRBIMDocument({ key, fileName }: { key: string; fileName: string }) {
  const userId = await requireAdmin();

  assertRBIMKey(key);

  const [current] = await db
    .select({ fileKey: rbimRegistryTable.fileKey, fileName: rbimRegistryTable.fileName })
    .from(rbimRegistryTable)
    .where(eq(rbimRegistryTable.id, 1));
  const uploadedAt = new Date();

  await db
    .insert(rbimRegistryTable)
    .values({
      id: 1,
      fileKey: key,
      fileName,
      uploadedBy: userId,
      uploadedAt,
    })
    .onConflictDoUpdate({
      target: rbimRegistryTable.id,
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
      console.error("Failed to delete replaced RBIM file:", error);
    }
  }

  await logAudit({
    action: current?.fileKey ? "updated" : "created",
    entityType: "barangay-settings",
    entityId: 1,
    summary: `${current?.fileKey ? "Replaced" : "Uploaded"} the RBIM registry`,
    changes: [{ label: "RBIM Registry", from: current?.fileName ?? null, to: fileName }],
  });
}
