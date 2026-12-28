"use client";

import type { MediaItem } from "@/components/file-uploader";
import { setDocumentRequestStatus } from "@/actions/document-requests";
import type { DocumentRequest } from "@/db/schema";
import { useSaveStatus } from "@/hooks/use-save-status";

export function useSetDocumentRequestStatus(request: DocumentRequest, onSaved?: () => void) {
  return useSaveStatus<DocumentRequest["status"]>({
    queryKeys: ["document-requests"],
    uploadPrefix: (status) =>
      status === "Rejected" ? "document-requests/rejection-attachments" : "document-requests/pickup-attachments",
    setStatus: (status, details) => setDocumentRequestStatus(request.id, status, details, request.updatedAt),
    replacedFiles: ({ status, message }) => [
      // Claiming a request, or undoing it, keeps the pickup details.
      ...(status === "Claimed" || (status === "Ready for Pickup" && !message)
        ? []
        : (request.pickupAttachments as MediaItem[])),
      ...(request.rejectionAttachments as MediaItem[]),
    ],
    successMessage: (status) => (status === "Rejected" ? "Request rejected." : `Request marked as ${status}.`),
    onSaved,
  });
}
