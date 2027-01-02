"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { deleteRemovedFiles } from "@/lib/storage";
import { deleteDocumentRequest } from "@/actions/document-requests";
import type { DocumentRequest } from "@/db/schema";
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

interface DeleteDocumentRequestDialogProps {
  request: DocumentRequest;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function DeleteDocumentRequestDialog({
  request,
  open,
  onOpenChange,
}: DeleteDocumentRequestDialogProps) {
  const queryClient = useQueryClient();

  const { mutate: handleDelete, isPending } = useMutation({
    mutationFn: async () => {
      await deleteDocumentRequest(request.id);
      return deleteRemovedFiles([
        ...(request.paymentReceipt as MediaItem[]),
        ...(request.supportingDocuments as MediaItem[]),
        ...(request.proofOfEligibility as MediaItem[]),
        ...(request.pickupAttachments as MediaItem[]),
        ...(request.rejectionAttachments as MediaItem[]),
        ...(request.excessRefund?.receipt ?? []),
      ], []);
    },
    onSuccess: (cleanupFailed) => {
      queryClient.invalidateQueries({ queryKey: ["document-requests"] });
      toast.success("Request deleted successfully.");
      if (cleanupFailed) toast.error("Some request files could not be deleted.");
      onOpenChange(false);
    },
    onError: () => {
      toast.error("Failed to delete request. Please try again.");
    },
  });

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this request?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete this {request.documentType} request and all its files.
            This action cannot be undone.
            {(request.paymentReceipt.length > 0 || request.officialReceiptNumber) &&
              " It was already paid, and deleting it also deletes the payment's record and doesn't refund it."}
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
