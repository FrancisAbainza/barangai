"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { MediaItem } from "@/components/file-uploader";
import { deleteRemovedFiles, uploadAddedFiles, type UploadPrefix } from "@/lib/storage";

export type StatusChange<Status extends string> = {
  status: Status;
  // What the resident is told. Not every status has them.
  message?: string;
  attachments?: MediaItem[];
};

type StatusDetails = { message: string; attachments: MediaItem[] };

// Saves the status an admin sets, in the Set Status tab or from the actions menu. Each kind of
// submission has its own hook around this, e.g. `useSetComplaintStatus`.
export function useSaveStatus<Status extends string>({
  queryKeys,
  uploadPrefix,
  setStatus,
  replacedFiles,
  successMessage,
  onSaved,
}: {
  // The first part of the query keys to load again.
  queryKeys: string[];
  uploadPrefix: (status: Status) => UploadPrefix;
  setStatus: (status: Status, details?: StatusDetails) => Promise<{ error: string } | undefined>;
  // The attachments of the submission's old status, which the new one doesn't keep.
  replacedFiles: (change: StatusChange<Status>) => { key?: string }[];
  successMessage: (status: Status) => string;
  // Not called if the component using this is gone by then, so a dialog closed while saving can't
  // close the one opened after it.
  onSaved?: () => void;
}) {
  const queryClient = useQueryClient();

  const { mutateAsync, isPending } = useMutation({
    mutationFn: async (change: StatusChange<Status>) => {
      const { status, message, attachments = [] } = change;
      const uploaded = await uploadAddedFiles(attachments, uploadPrefix(status));

      const result = await setStatus(
        status,
        message || uploaded.length > 0 ? { message: message ?? "", attachments: uploaded } : undefined
      );
      if (result?.error) {
        // The form still has the files, and uploads them again if the admin tries again.
        await deleteRemovedFiles(uploaded, []);
        throw new Error(result.error);
      }
      // Only now, since a refused change keeps them. A file that can't be deleted doesn't fail the change.
      await deleteRemovedFiles(replacedFiles(change), uploaded);
    },
    onSuccess: (_data, { status }) => {
      toast.success(successMessage(status));
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to update status. Please try again.");
    },
    // Also after an error, since the submission may have changed while it was open.
    onSettled: () => {
      for (const key of queryKeys) queryClient.invalidateQueries({ queryKey: [key] });
    },
  });

  async function saveStatus(change: StatusChange<Status>) {
    // onError already shows it, and an uncaught error opens Next.js's error screen in development.
    await mutateAsync(change, { onSuccess: onSaved }).catch(() => {});
  }

  return { saveStatus, isSaving: isPending };
}
