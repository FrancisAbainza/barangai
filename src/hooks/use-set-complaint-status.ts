"use client";

import type { MediaItem } from "@/components/file-uploader";
import { setComplaintStatus } from "@/actions/complaints";
import type { Complaint } from "@/db/schema";
import { useSaveStatus } from "@/hooks/use-save-status";

export function useSetComplaintStatus(complaint: Complaint, onSaved?: () => void) {
  return useSaveStatus<Complaint["status"]>({
    queryKeys: ["complaints"],
    uploadPrefix: (status) =>
      status === "Dismissed" ? "complaints/dismissal-attachments" : "complaints/resolution-attachments",
    setStatus: (status, details) => setComplaintStatus(complaint.id, status, details, complaint.updatedAt),
    replacedFiles: () => [
      ...(complaint.resolutionAttachments as MediaItem[]),
      ...(complaint.dismissalAttachments as MediaItem[]),
    ],
    successMessage: (status) =>
      status === "Dismissed" ? "Complaint dismissed." : `Complaint marked as ${status}.`,
    onSaved,
  });
}
