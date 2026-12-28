"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CourtReservationRefundForm from "@/components/court-reservation/forms/court-reservation-refund-form";
import { useSetCourtReservationStatus } from "@/hooks/use-set-court-reservation-status";
import type { CourtReservation } from "@/db/schema";

interface RefundCourtReservationDialogProps {
  reservation: CourtReservation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function RefundCourtReservationDialog({
  reservation,
  open,
  onOpenChange,
}: RefundCourtReservationDialogProps) {
  const { saveStatus } = useSetCourtReservationStatus(reservation, () => onOpenChange(false));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Refund Details</DialogTitle>
        </DialogHeader>

        <CourtReservationRefundForm
          reservation={reservation}
          onSubmit={({ receipt, note }) => saveStatus({ status: "Refunded", message: note, attachments: receipt })}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
