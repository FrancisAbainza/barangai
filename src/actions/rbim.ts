"use server";

import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { eq, ne, sql } from "drizzle-orm";
import { db } from "@/db/config";
import { verifyResidentIdentityAgainstRBIM } from "@/actions/resident-profile";
import {
  rbimRecordsTable,
  rbimRegistryTable,
  residentProfilesTable,
  type NewRBIMRecord,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { getUserDisplayInfo } from "@/lib/clerk-users";
import { logAudit } from "@/lib/audit";
import { normalizeEmail, normalizeName } from "@/lib/normalization";
import { bucket, r2 } from "@/lib/r2";
import { z } from "zod";

const rbimRecordInputSchema = z.object({
  email: z.string().trim(),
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

  const residentProfiles = await db
    .select()
    .from(residentProfilesTable)
    .where(ne(residentProfilesTable.status, "Deleted"));
  for (const profile of residentProfiles) {
    const verification = await verifyResidentIdentityAgainstRBIM({
      email: profile.email,
      firstName: profile.firstName ?? "",
      lastName: profile.lastName ?? "",
    });

    if (verification.status === "verified") {
      const records = await db
        .select()
        .from(rbimRecordsTable)
        .where(
          eq(
            sql`lower(trim(${rbimRecordsTable.email}))`,
            normalizeEmail(profile.email),
          ),
        );
      const matchingRecords = records.filter(
        (record) =>
          normalizeName(record.firstName) === normalizeName(profile.firstName) &&
          normalizeName(record.lastName) === normalizeName(profile.lastName),
      );

      if (matchingRecords.length === 1) {
        await db
          .update(residentProfilesTable)
          .set({ ...matchingRecords[0], status: "Verified", updatedAt: new Date() })
          .where(eq(residentProfilesTable.userId, profile.userId));
        continue;
      }
    }

    if (profile.status !== "Unverified") {
      await db
        .update(residentProfilesTable)
        .set({ status: "Unverified", updatedAt: new Date() })
        .where(eq(residentProfilesTable.userId, profile.userId));
    }
  }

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
