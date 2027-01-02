"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { MediaItem } from "@/components/file-uploader";
import { deleteRemovedFiles, uploadAddedFiles, type UploadPrefix } from "@/lib/storage";
import { getWalkInStatusError, type WalkInStatus, type WalkInType } from "@/schemas/walk-in-schema";

type Submission = {
  // The files to upload, by where they go.
  files: { items: MediaItem[] | undefined; prefix: UploadPrefix }[];
  // Gets the uploaded files in the same order.
  save: (uploaded: MediaItem[][]) => Promise<{ error: string } | undefined>;
};

// Uploads the files of a walk-in submission and saves it. Returns a function that never rejects, since the
// admin is already told about an error.
export function useEncodeWalkIn({
  type,
  status,
  queryKeys,
  onSaved,
}: {
  type: WalkInType;
  status: WalkInStatus;
  queryKeys: string[];
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();

  const { mutateAsync } = useMutation({
    mutationFn: async ({ files, save }: Submission) => {
      const uploaded = await Promise.all(files.map(({ items, prefix }) => uploadAddedFiles(items ?? [], prefix)));
      const result = await save(uploaded);
      // Refused, so nothing uses the files. After a thrown error, it may have been saved anyway.
      if (result?.error) await deleteRemovedFiles(uploaded.flat(), []);
      return result?.error;
    },
    onSuccess: (error) => {
      for (const queryKey of queryKeys) queryClient.invalidateQueries({ queryKey: [queryKey] });
      if (error) {
        toast.error(error);
        return;
      }
      toast.success("Walk-in encoded successfully.");
      onSaved();
    },
    onError: () => {
      toast.error("Failed to encode the walk-in. Check the list before trying again, in case it was saved.");
    },
  });

  return async (submission: Submission) => {
    const statusError = getWalkInStatusError(type, status);
    if (statusError) {
      toast.error(statusError);
      return;
    }
    await mutateAsync(submission).catch(() => {});
  };
}
