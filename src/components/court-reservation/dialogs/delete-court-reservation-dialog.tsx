"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { deleteRemovedFiles } from "@/lib/storage";
import { deleteCourtReservation, type CourtReservationWithRequester } from "@/actions/court-reservations";
import { isPaid } from "@/lib/pages/court-reservations";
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

interface DeleteCourtReservationDialogProps {
  reservation: CourtReservationWithRequester;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function DeleteCourtReservationDialog({
  reservation,
  open,
  onOpenChange,
}: DeleteCourtReservationDialogProps) {
  const queryClient = useQueryClient();

  const needsRefund = isPaid(reservation) && reservation.status !== "Refunded";

  const { mutate: handleDelete, isPending } = useMutation({
    mutationFn: async () => {
      await deleteCourtReservation(reservation.id);
      return deleteRemovedFiles([
        ...(reservation.gcashPayment as MediaItem[]),
        ...(reservation.rejectionAttachments as MediaItem[]),
        ...(reservation.refundReceipt as MediaItem[]),
        ...(reservation.approvalAttachments as MediaItem[]),
      ], []);
    },
    onSuccess: (cleanupFailed) => {
      queryClient.invalidateQueries({ queryKey: ["court-reservations"] });
      queryClient.invalidateQueries({ queryKey: ["court-reservation-taken-ranges"] });
      toast.success("Reservation deleted successfully.");
      if (cleanupFailed) toast.error("Some reservation files could not be deleted.");
      onOpenChange(false);
    },
    onError: () => {
      toast.error("Failed to delete reservation. Please try again.");
    },
  });

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this reservation?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete this court reservation and all its files. This action cannot be
            undone.
            {needsRefund &&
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
