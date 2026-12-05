"use server";

import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { db } from "@/db/config";
import { rbimRegistryTable } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { getUserDisplayInfo } from "@/lib/clerk-users";
import { logAudit } from "@/lib/audit";
import { bucket, r2 } from "@/lib/r2";

export type RBIMDocumentInfo = {
  fileKey: string;
  fileName: string;
  uploadedByName: string;
  uploadedAt: Date;
};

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
