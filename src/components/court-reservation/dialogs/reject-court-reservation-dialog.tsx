"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CourtReservationRejectionForm from "@/components/court-reservation/forms/court-reservation-rejection-form";
import { useSetCourtReservationStatus } from "@/hooks/use-set-court-reservation-status";
import type { CourtReservation } from "@/db/schema";

interface RejectCourtReservationDialogProps {
  reservation: CourtReservation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function RejectCourtReservationDialog({
  reservation,
  open,
  onOpenChange,
}: RejectCourtReservationDialogProps) {
  const { saveStatus } = useSetCourtReservationStatus(reservation, () => onOpenChange(false));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Rejection Details</DialogTitle>
        </DialogHeader>

        <CourtReservationRejectionForm
          onSubmit={({ reason, attachments }) => saveStatus({ status: "Rejected", message: reason, attachments })}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
