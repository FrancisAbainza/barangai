// Server-only — never import in Client Components.
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { or, sql } from "drizzle-orm";
import type { MediaItem } from "@/components/file-uploader";
import { db } from "@/db/config";
import {
  businessesTable,
  complaintsTable,
  courtReservationsTable,
  documentRequestsTable,
  residentProfilesTable,
} from "@/db/schema";
import { bucket, r2 } from "@/lib/r2";
import type { UploadPrefix } from "@/lib/storage";

type StoredFile = Omit<MediaItem, "file">;

// The keys come from the browser, so a new one has to be the user's own upload to `prefix`. Otherwise a
// submission could point to someone else's file, which would be deleted along with it. Files already on
// the record (`savedFiles`) stay allowed, since older keys don't include their uploader.
export function assertOwnUploads(
  files: readonly StoredFile[],
  prefix: UploadPrefix,
  userId: string,
  savedFiles: readonly StoredFile[] = []
) {
  const savedKeys = new Set(savedFiles.map((file) => file.key));
  for (const { key } of files) {
    if (typeof key !== "string" || key.split("/").includes("..")) throw new Error("Invalid file.");
    if (!savedKeys.has(key) && !key.startsWith(`${prefix}/${userId}/`)) throw new Error("Invalid file.");
  }
}

// Where the files that residents upload are saved.
const RESIDENT_FILES = [
  { prefix: "document-requests/payment-receipts", columns: [documentRequestsTable.paymentReceipt] },
  { prefix: "document-requests/supporting-documents", columns: [documentRequestsTable.supportingDocuments] },
  { prefix: "document-requests/eligibility-proofs", columns: [documentRequestsTable.proofOfEligibility] },
  { prefix: "complaints/evidence", columns: [complaintsTable.evidence] },
  { prefix: "court-reservations/gcash-payments", columns: [courtReservationsTable.gcashPayment] },
  { prefix: "community-hub/photos", columns: [businessesTable.photos] },
  { prefix: "community-hub/permits", columns: [businessesTable.permit] },
  { prefix: "profile/valid-id", columns: [residentProfilesTable.validIdFront, residentProfilesTable.validIdBack] },
] as const satisfies readonly { prefix: UploadPrefix; columns: readonly unknown[] }[];

// Whether a record still has the file, so a resident can't delete a receipt or ID the barangay relies on.
export async function isResidentFileInUse(key: string): Promise<boolean> {
  const files = RESIDENT_FILES.find(({ prefix }) => key.startsWith(`${prefix}/`));
  if (!files) return false;

  const value = JSON.stringify([{ key }]);
  const [row] = await db
    .select({ found: sql<number>`1` })
    .from(files.columns[0].table)
    .where(or(...files.columns.map((column) => sql`${column}::jsonb @> ${value}::jsonb`)))
    .limit(1);
  return !!row;
}

// For files the signed-in user can't delete from the browser, such as the attachments that admins add to
// a resident's submission. The record is already saved, so a failure is only logged.
export async function deleteStoredFiles(files: readonly StoredFile[]) {
  const keys = files.map((file) => file.key).filter((key): key is string => !!key);
  const results = await Promise.allSettled(
    keys.map((key) => r2.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })))
  );
  for (const result of results) {
    if (result.status === "rejected") console.error("Failed to delete a file:", result.reason);
  }
}
