"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { deleteRemovedFiles } from "@/lib/storage";
import { deleteNews } from "@/actions/news";
import type { NewsWithAuthor } from "@/actions/news";
import type { MediaItem } from "../file-uploader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";

interface DeleteNewsDialogProps {
  news: NewsWithAuthor;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function DeleteNewsDialog({ news, open, onOpenChange }: DeleteNewsDialogProps) {
  const queryClient = useQueryClient();

  const { mutate: handleDelete, isPending } = useMutation({
    mutationFn: async () => {
      await deleteNews(news.id);
      return deleteRemovedFiles([
        ...(news.media as MediaItem[]),
        ...(news.attachments as MediaItem[]),
      ], []);
    },
    onSuccess: (cleanupFailed) => {
      queryClient.invalidateQueries({ queryKey: ["news"] });
      toast.success("News post deleted successfully.");
      if (cleanupFailed) toast.error("Some news files could not be deleted.");
      onOpenChange(false);
    },
    onError: () => {
      toast.error("Failed to delete news post. Please try again.");
    },
  });

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete news post?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete &ldquo;{news.title}&rdquo; and all its files. This action
            cannot be undone.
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
