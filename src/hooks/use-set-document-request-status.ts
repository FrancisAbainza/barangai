"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { setDocumentRequestStatus } from "@/actions/document-requests";
import type { MediaItem } from "@/components/file-uploader";
import type { DocumentRequest } from "@/db/schema";
import { deleteRemovedFiles, uploadAddedFiles } from "@/lib/storage";

type StatusChange = {
  status: "Ready for Pickup" | "Processing" | "Rejected";
  // What the requester is told. Processing has neither.
  message?: string;
  attachments?: MediaItem[];
};

// Saves the status an admin sets in a dialog. `onSaved` isn't called if the component using this is
// gone by then, so a dialog closed while saving can't close the one opened after it.
export function useSetDocumentRequestStatus(request: DocumentRequest, onSaved: () => void) {
  const queryClient = useQueryClient();

  const { mutateAsync, isPending } = useMutation({
    mutationFn: async ({ status, message, attachments = [] }: StatusChange) => {
      const uploaded = await uploadAddedFiles(
        attachments,
        status === "Rejected"
          ? "document-requests/rejection-attachments"
          : "document-requests/pickup-attachments"
      );

      const result = await setDocumentRequestStatus(
        request.id,
        status,
        message ? { message, attachments: uploaded } : undefined,
        request.updatedAt
      );
      if (result?.error) {
        // The form still has the files, and uploads them again if the admin tries again.
        await deleteRemovedFiles(uploaded, []);
        throw new Error(result.error);
      }
    },
    onSuccess: (_data, { status }) => {
      toast.success(status === "Rejected" ? "Request rejected." : `Request marked as ${status}.`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to update status. Please try again.");
    },
    // Also after an error, since the request may have changed while it was open.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["document-requests"] });
    },
  });

  async function saveStatus(change: StatusChange) {
    // onError already shows it, and an uncaught error opens Next.js's error screen in development.
    await mutateAsync(change, { onSuccess: onSaved }).catch(() => {});
  }

  return { saveStatus, isSaving: isPending };
}
