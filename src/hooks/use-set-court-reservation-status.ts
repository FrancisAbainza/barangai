"use client";

import type { MediaItem } from "@/components/file-uploader";
import { setCourtReservationStatus } from "@/actions/court-reservations";
import type { CourtReservation } from "@/db/schema";
import { useSaveStatus } from "@/hooks/use-save-status";
import type { UploadPrefix } from "@/lib/storage";

const UPLOAD_PREFIXES: Partial<Record<CourtReservation["status"], UploadPrefix>> = {
  Approved: "court-reservations/approval-attachments",
  Refunded: "court-reservations/refund-receipts",
};

export function useSetCourtReservationStatus(reservation: CourtReservation, onSaved?: () => void) {
  return useSaveStatus<CourtReservation["status"]>({
    queryKeys: ["court-reservations", "court-reservation-taken-ranges"],
    uploadPrefix: (status) => UPLOAD_PREFIXES[status] ?? "court-reservations/rejection-attachments",
    setStatus: (status, details) =>
      setCourtReservationStatus(reservation.id, status, details, reservation.updatedAt),
    replacedFiles: () => [
      ...(reservation.approvalAttachments as MediaItem[]),
      ...(reservation.rejectionAttachments as MediaItem[]),
      ...(reservation.refundReceipt as MediaItem[]),
    ],
    successMessage: (status) =>
      status === "Pending" ? "Reservation marked as Pending." : `Reservation ${status.toLowerCase()}.`,
    onSaved,
  });
}
