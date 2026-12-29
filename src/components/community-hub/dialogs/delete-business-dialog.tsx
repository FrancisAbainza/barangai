"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { deleteRemovedFiles } from "@/lib/storage";
import { deleteBusiness } from "@/actions/business";
import type { Business } from "@/db/schema";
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

interface DeleteBusinessDialogProps {
  business: Business;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function DeleteBusinessDialog({ business, open, onOpenChange }: DeleteBusinessDialogProps) {
  const queryClient = useQueryClient();

  const { mutate: handleDelete, isPending } = useMutation({
    mutationFn: async () => {
      await deleteBusiness(business.id);
      return deleteRemovedFiles([
        ...(business.photos as MediaItem[]),
        ...(business.permit as MediaItem[]),
      ], []);
    },
    onSuccess: (cleanupFailed) => {
      queryClient.invalidateQueries({ queryKey: ["businesses"] });
      toast.success("Business deleted successfully.");
      if (cleanupFailed) toast.error("Some business files could not be deleted.");
      onOpenChange(false);
    },
    onError: () => {
      toast.error("Failed to delete business. Please try again.");
    },
  });

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this business?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete &quot;{business.name}&quot; and all its files. This action cannot
            be undone.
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
