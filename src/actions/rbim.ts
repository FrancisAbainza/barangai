"use server";

import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db/config";
import {
  rbimRecordsTable,
  rbimRegistryTable,
  residentProfilesTable,
  type NewRBIMRecord,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { getUserDisplayInfo } from "@/lib/clerk-users";
import { logAudit } from "@/lib/audit";
import { bucket, r2 } from "@/lib/r2";
import { z } from "zod";

const rbimRecordInputSchema = z.object({
  email: z.string().trim().min(1),
  firstName: z.string().nullable(),
  middleName: z.string().nullable(),
  lastName: z.string().nullable(),
  nameSuffix: z.string().nullable(),
  residentialAddress: z.string().nullable(),
  dateOfBirth: z.iso.date().nullable(),
  sex: z.string().nullable(),
  civilStatus: z.string().nullable(),
  sectorCode: z.string().nullable(),
});

const RBIM_INSERT_CHUNK_SIZE = 5_000;

const residentMatchesRBIM = sql`EXISTS (
  SELECT 1
  FROM ${rbimRecordsTable}
  WHERE lower(trim(${rbimRecordsTable.email})) = lower(trim(${residentProfilesTable.email}))
    AND lower(regexp_replace(trim(coalesce(${rbimRecordsTable.firstName}, '')), '[[:space:]]+', ' ', 'g'))
      = lower(regexp_replace(trim(${residentProfilesTable.firstName}), '[[:space:]]+', ' ', 'g'))
    AND lower(regexp_replace(trim(coalesce(${rbimRecordsTable.lastName}, '')), '[[:space:]]+', ' ', 'g'))
      = lower(regexp_replace(trim(${residentProfilesTable.lastName}), '[[:space:]]+', ' ', 'g'))
)`;

export type RBIMDocumentInfo = {
  fileKey: string;
  fileName: string;
  uploadedByName: string;
  uploadedAt: Date;
};

export async function saveRBIMRecords(records: NewRBIMRecord[]) {
  await requireAdmin();

  const validatedRecords = z.array(rbimRecordInputSchema).parse(records);
  if (validatedRecords.length === 0) throw new Error("No RBIM records to import.");

  const insertStatements = [];
  for (let i = 0; i < validatedRecords.length; i += RBIM_INSERT_CHUNK_SIZE) {
    insertStatements.push(
      db
        .insert(rbimRecordsTable)
        .values(validatedRecords.slice(i, i + RBIM_INSERT_CHUNK_SIZE)),
    );
  }

  await db.batch([db.delete(rbimRecordsTable), ...insertStatements]);

  await db
    .update(residentProfilesTable)
    .set({ status: "Verified", updatedAt: new Date() })
    .where(
      and(
        ne(residentProfilesTable.status, "Deleted"),
        ne(residentProfilesTable.status, "Verified"),
        residentMatchesRBIM,
      ),
    );

  await db
    .update(residentProfilesTable)
    .set({ status: "Unverified", updatedAt: new Date() })
    .where(
      and(
        eq(residentProfilesTable.status, "Verified"),
        sql`NOT (${residentMatchesRBIM})`,
      ),
    );

  return { inserted: validatedRecords.length };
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

  if (!key.startsWith("rbim-registry/") || key.split("/").includes("..")) {
    throw new Error("Invalid RBIM file.");
  }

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
