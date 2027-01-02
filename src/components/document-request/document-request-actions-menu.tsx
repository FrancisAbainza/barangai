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
import { recordDocumentRequestExcessRefund, type DocumentRequestWithRequester } from "@/actions/document-requests";
import { documentRequestStatusEnum, type DocumentRequest } from "@/db/schema";
import { isAdminRole, isSuperAdminRole } from "@/lib/roles";
import { canRecordExcessRefund, PICKUP_DELIVERY_METHOD } from "@/lib/pages/document-requests";
import { useSetDocumentRequestStatus } from "@/hooks/use-set-document-request-status";
import DeleteDocumentRequestDialog from "@/components/document-request/dialogs/delete-document-request-dialog";
import AdminReadyForPickupDialog from "@/components/document-request/dialogs/admin-ready-for-pickup-dialog";
import AdminRejectDocumentRequestDialog from "@/components/document-request/dialogs/admin-reject-document-request-dialog";
import RecordExcessRefundDialog from "@/components/excess-refund/record-excess-refund-dialog";
import RecordAuditLogsDialog from "@/components/audit-logs/record-audit-logs-dialog";
import EditDocumentRequestDialog from "@/components/document-request/dialogs/edit-document-request-dialog";

export default function DocumentRequestActionsMenu({
  request,
}: {
  request: DocumentRequestWithRequester;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [readyForPickupOpen, setReadyForPickupOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [excessRefundOpen, setExcessRefundOpen] = useState(false);
  const [auditLogsOpen, setAuditLogsOpen] = useState(false);

  const { user } = useUser();
  const isAdmin = isAdminRole(user?.publicMetadata?.role as string | undefined);
  const isSuperAdmin = isSuperAdminRole(user?.publicMetadata?.role as string | undefined);
  // Not one that staff encoded for them, whose details and payment the barangay recorded.
  const isOwnRequest = request.requesterId === user?.id && !request.encodedBy;

  const { saveStatus, isSaving } = useSetDocumentRequestStatus(request);

  function handleStatusSelect(status: DocumentRequest["status"]) {
    // Coming back from Claimed keeps the pickup details that were already filled in.
    if (status === "Ready for Pickup" && request.status !== "Claimed") {
      setReadyForPickupOpen(true);
      return;
    }
    if (status === "Rejected") {
      setRejectOpen(true);
      return;
    }
    saveStatus({ status });
  }

  // A resident can only edit or delete their own Pending request.
  if (!isAdmin && !(isOwnRequest && request.status === "Pending")) return null;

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
          {isOwnRequest && request.status === "Pending" && (
            <DropdownMenuItem onSelect={() => setEditOpen(true)}>
              <Pencil />
              Edit request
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
                  {/* Online soft copies are claimed automatically when the requester opens them. */}
                  {documentRequestStatusEnum.enumValues
                    .filter(
                      (status) =>
                        status !== "Expired" &&
                        (status !== "Claimed" ||
                          (request.receiveVia === PICKUP_DELIVERY_METHOD && request.status === "Ready for Pickup"))
                    )
                    .map((status) => (
                      <DropdownMenuItem
                        key={status}
                        disabled={status === request.status || isSaving}
                        onSelect={() => handleStatusSelect(status)}
                      >
                        {status}
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
          )}

          {isAdmin && canRecordExcessRefund(request) && (
            <DropdownMenuItem onSelect={() => setExcessRefundOpen(true)}>
              <Undo2 />
              {request.excessRefund ? "Edit excess refund" : "Record excess refund"}
            </DropdownMenuItem>
          )}

          {(isAdmin || request.status === "Pending") && (
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
              <Trash2 />
              Delete request
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {isOwnRequest && request.status === "Pending" && (
        <EditDocumentRequestDialog request={request} open={editOpen} onOpenChange={setEditOpen} />
      )}
      <DeleteDocumentRequestDialog request={request} open={deleteOpen} onOpenChange={setDeleteOpen} />
      {isAdmin && (
        <>
          <AdminReadyForPickupDialog
            request={request}
            open={readyForPickupOpen}
            onOpenChange={setReadyForPickupOpen}
          />
          <AdminRejectDocumentRequestDialog request={request} open={rejectOpen} onOpenChange={setRejectOpen} />
          <RecordExcessRefundDialog
            submission={request}
            uploadPrefix="document-requests/refund-receipts"
            queryKey="document-requests"
            record={recordDocumentRequestExcessRefund}
            open={excessRefundOpen}
            onOpenChange={setExcessRefundOpen}
          />
        </>
      )}
      {isSuperAdmin && (
        <RecordAuditLogsDialog
          entityType="document-request"
          entityId={request.id}
          open={auditLogsOpen}
          onOpenChange={setAuditLogsOpen}
        />
      )}
    </>
  );
}
