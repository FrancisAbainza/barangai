"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CourtReservationApprovalForm from "@/components/court-reservation/forms/court-reservation-approval-form";
import { useSetCourtReservationStatus } from "@/hooks/use-set-court-reservation-status";
import type { CourtReservation } from "@/db/schema";

interface ApproveCourtReservationDialogProps {
  reservation: CourtReservation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ApproveCourtReservationDialog({
  reservation,
  open,
  onOpenChange,
}: ApproveCourtReservationDialogProps) {
  const { saveStatus } = useSetCourtReservationStatus(reservation, () => onOpenChange(false));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Approval Details</DialogTitle>
        </DialogHeader>

        <CourtReservationApprovalForm
          reservation={reservation}
          onSubmit={(data) => saveStatus({ status: "Approved", ...data })}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
