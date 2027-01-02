"use client";

import type { ReactNode } from "react";
import CourtReservationApprovalForm from "@/components/court-reservation/forms/court-reservation-approval-form";
import CourtReservationRefundForm from "@/components/court-reservation/forms/court-reservation-refund-form";
import CourtReservationRejectionForm from "@/components/court-reservation/forms/court-reservation-rejection-form";
import SetStatusTab, { type SetStatusProps } from "@/components/set-status-tab";
import type { CourtReservation } from "@/db/schema";
import { useSetCourtReservationStatus } from "@/hooks/use-set-court-reservation-status";
import { canChangeStatus } from "@/lib/pages/court-reservations";

// For a Pending reservation, or an Expired one waiting for its refund.
export default function SetCourtReservationStatus({
  reservation,
  onSaved,
  ...skipProps
}: SetStatusProps & { reservation: CourtReservation }) {
  const { saveStatus, isSaving } = useSetCourtReservationStatus(reservation, onSaved);

  const options: { status: CourtReservation["status"]; content: (skipButton: ReactNode) => ReactNode }[] = [
    {
      status: "Approved",
      content: (skipButton: ReactNode) => (
        <CourtReservationApprovalForm
          reservation={reservation}
          onSubmit={(data) => saveStatus({ status: "Approved", ...data })}
          secondaryButton={skipButton}
        />
      ),
    },
    {
      status: "Rejected",
      content: (skipButton: ReactNode) => (
        <CourtReservationRejectionForm
          onSubmit={({ reason, attachments }) => saveStatus({ status: "Rejected", message: reason, attachments })}
          secondaryButton={skipButton}
        />
      ),
    },
    {
      status: "Refunded",
      content: (skipButton: ReactNode) => (
        <CourtReservationRefundForm
          reservation={reservation}
          onSubmit={({ receipt, note }) => saveStatus({ status: "Refunded", message: note, attachments: receipt })}
          secondaryButton={skipButton}
        />
      ),
    },
  ];
  // The usual next step for an Expired one.
  if (reservation.status === "Expired") options.reverse();

  return (
    <SetStatusTab
      label="Set this reservation to"
      options={options.filter(({ status }) => canChangeStatus(reservation, status))}
      isSaving={isSaving}
      {...skipProps}
    />
  );
}
