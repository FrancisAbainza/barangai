"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import { ListChecks, MoreHorizontal, Pencil, ScrollText, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { recordCourtReservationExcessRefund, type CourtReservationWithRequester } from "@/actions/court-reservations";
import { courtReservationStatusEnum, type CourtReservation } from "@/db/schema";
import { canChangeStatus, canRecordExcessRefund } from "@/lib/pages/court-reservations";
import { isAdminRole, isSuperAdminRole } from "@/lib/roles";
import { useSetCourtReservationStatus } from "@/hooks/use-set-court-reservation-status";
import DeleteCourtReservationDialog from "@/components/court-reservation/dialogs/delete-court-reservation-dialog";
import RejectCourtReservationDialog from "@/components/court-reservation/dialogs/reject-court-reservation-dialog";
import RefundCourtReservationDialog from "@/components/court-reservation/dialogs/refund-court-reservation-dialog";
import RecordExcessRefundDialog from "@/components/excess-refund/record-excess-refund-dialog";
import RecordAuditLogsDialog from "@/components/audit-logs/record-audit-logs-dialog";
import EditCourtReservationDialog from "@/components/court-reservation/dialogs/edit-court-reservation-dialog";

// Only the cron job sets Expired.
const SETTABLE_STATUSES = courtReservationStatusEnum.enumValues.filter((status) => status !== "Expired");

export default function CourtReservationActionsMenu({
  reservation,
}: {
  reservation: CourtReservationWithRequester;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [excessRefundOpen, setExcessRefundOpen] = useState(false);
  const [auditLogsOpen, setAuditLogsOpen] = useState(false);

  const { user } = useUser();
  const isAdmin = isAdminRole(user?.publicMetadata?.role as string | undefined);
  const isSuperAdmin = isSuperAdminRole(user?.publicMetadata?.role as string | undefined);
  // Not one that staff encoded for them, whose details and payment the barangay recorded.
  const isOwnReservation = reservation.requesterId === user?.id && !reservation.encodedBy;

  const { saveStatus, isSaving } = useSetCourtReservationStatus(reservation);

  function handleStatusSelect(status: CourtReservation["status"]) {
    if (status === "Rejected") {
      setRejectOpen(true);
      return;
    }
    if (status === "Refunded") {
      setRefundOpen(true);
      return;
    }
    saveStatus({ status });
  }

  // A resident can only edit or delete their own Pending reservation.
  if (!isAdmin && !(isOwnReservation && reservation.status === "Pending")) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm">
            <MoreHorizontal />
            <span className="sr-only">Open actions menu</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {isOwnReservation && reservation.status === "Pending" && (
            <DropdownMenuItem onSelect={() => setEditOpen(true)}>
              <Pencil />
              Edit reservation
            </DropdownMenuItem>
          )}

          {isSuperAdmin && (
            <DropdownMenuItem onSelect={() => setAuditLogsOpen(true)}>
              <ScrollText />
              Audit Logs
            </DropdownMenuItem>
          )}

          {isAdmin && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <ListChecks />
                Set status
              </DropdownMenuSubTrigger>
              <DropdownMenuPortal>
                <DropdownMenuSubContent>
                  {SETTABLE_STATUSES.map((status) => (
                    <DropdownMenuItem
                      key={status}
                      disabled={!canChangeStatus(reservation, status) || isSaving}
                      onSelect={() => handleStatusSelect(status)}
                    >
                      {status}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
          )}

          {isAdmin && canRecordExcessRefund(reservation) && (
            <DropdownMenuItem onSelect={() => setExcessRefundOpen(true)}>
              <Undo2 />
              {reservation.excessRefund ? "Edit excess refund" : "Record excess refund"}
            </DropdownMenuItem>
          )}

          {(isAdmin || reservation.status === "Pending") && (
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
              <Trash2 />
              Delete reservation
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {isOwnReservation && reservation.status === "Pending" && (
        <EditCourtReservationDialog
          reservation={reservation}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}
      <DeleteCourtReservationDialog reservation={reservation} open={deleteOpen} onOpenChange={setDeleteOpen} />
      {isAdmin && (
        <>
          <RejectCourtReservationDialog reservation={reservation} open={rejectOpen} onOpenChange={setRejectOpen} />
          <RefundCourtReservationDialog reservation={reservation} open={refundOpen} onOpenChange={setRefundOpen} />
          <RecordExcessRefundDialog
            submission={reservation}
            uploadPrefix="court-reservations/refund-receipts"
            queryKey="court-reservations"
            record={recordCourtReservationExcessRefund}
            open={excessRefundOpen}
            onOpenChange={setExcessRefundOpen}
          />
        </>
      )}
      {isSuperAdmin && (
        <RecordAuditLogsDialog
          entityType="court-reservation"
          entityId={reservation.id}
          open={auditLogsOpen}
          onOpenChange={setAuditLogsOpen}
        />
      )}
    </>
  );
}
