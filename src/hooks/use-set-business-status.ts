"use client";

import type { MediaItem } from "@/components/file-uploader";
import { setBusinessStatus } from "@/actions/business";
import type { Business } from "@/db/schema";
import { useSaveStatus } from "@/hooks/use-save-status";

export function useSetBusinessStatus(business: Business, onSaved?: () => void) {
  return useSaveStatus<Business["status"]>({
    queryKeys: ["businesses"],
    uploadPrefix: () => "community-hub/rejection-attachments",
    setStatus: (status, details) =>
      setBusinessStatus(
        business.id,
        status,
        details && { reason: details.message, attachments: details.attachments },
        business.updatedAt
      ),
    replacedFiles: () => business.rejectionAttachments as MediaItem[],
    successMessage: (status) => (status === "Rejected" ? "Business rejected." : `Business marked as ${status}.`),
    onSaved,
  });
}
