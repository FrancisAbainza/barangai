"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { deleteRemovedFiles } from "@/lib/storage";
import { deleteComplaint } from "@/actions/complaints";
import type { Complaint } from "@/db/schema";
import type { MediaItem } from "@/components/file-uploader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface DeleteComplaintDialogProps {
  complaint: Complaint;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function DeleteComplaintDialog({
  complaint,
  open,
  onOpenChange,
}: DeleteComplaintDialogProps) {
  const queryClient = useQueryClient();

  const { mutate: handleDelete, isPending } = useMutation({
    mutationFn: async () => {
      await deleteComplaint(complaint.id);
      return deleteRemovedFiles([
        ...(complaint.evidence as MediaItem[]),
        ...(complaint.resolutionAttachments as MediaItem[]),
        ...(complaint.dismissalAttachments as MediaItem[]),
      ], []);
    },
    onSuccess: (cleanupFailed) => {
      queryClient.invalidateQueries({ queryKey: ["complaints"] });
      toast.success("Complaint deleted successfully.");
      if (cleanupFailed) toast.error("Some complaint files could not be deleted.");
      onOpenChange(false);
    },
    onError: () => {
      toast.error("Failed to delete complaint. Please try again.");
    },
  });

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this complaint?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete the &quot;{complaint.subject}&quot; complaint and all its
            files. This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={isPending}
            onClick={(e) => {
              e.preventDefault();
              handleDelete();
            }}
          >
            {isPending ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
