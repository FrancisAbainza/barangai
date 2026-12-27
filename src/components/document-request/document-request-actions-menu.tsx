"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, ListChecks, MoreHorizontal, Pencil, ScrollText, Trash2 } from "lucide-react";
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
import { setDocumentRequestStatus, type DocumentRequestWithRequester } from "@/actions/document-requests";
import { documentRequestStatusEnum, type DocumentRequest } from "@/db/schema";
import { isAdminRole, isSuperAdminRole } from "@/lib/roles";
import { PICKUP_DELIVERY_METHOD } from "@/lib/pages/document-requests";
import { deleteFile } from "@/lib/storage";
import type { MediaItem } from "@/components/file-uploader";
import ViewDocumentRequestDialog from "@/components/document-request/dialogs/view-document-request-dialog";
import DeleteDocumentRequestDialog from "@/components/document-request/dialogs/delete-document-request-dialog";
import AdminReadyForPickupDialog from "@/components/document-request/dialogs/admin-ready-for-pickup-dialog";
import AdminRejectDocumentRequestDialog from "@/components/document-request/dialogs/admin-reject-document-request-dialog";
import RecordAuditLogsDialog from "@/components/audit-logs/record-audit-logs-dialog";
import EditDocumentRequestDialog from "@/components/document-request/dialogs/edit-document-request-dialog";

export default function DocumentRequestActionsMenu({
  request,
}: {
  request: DocumentRequestWithRequester;
}) {
  const [viewOpen, setViewOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [readyForPickupOpen, setReadyForPickupOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [auditLogsOpen, setAuditLogsOpen] = useState(false);
  const queryClient = useQueryClient();

  const { user } = useUser();
  const isAdmin = isAdminRole(user?.publicMetadata?.role as string | undefined);
  const isSuperAdmin = isSuperAdminRole(user?.publicMetadata?.role as string | undefined);
  const isOwnRequest = request.requesterId === user?.id;

  const { mutate: changeStatus, isPending: isChangingStatus } = useMutation({
    mutationFn: async (status: DocumentRequest["status"]) => {
      // The files are deleted only once the status change went through, since it can be refused.
      const result = await setDocumentRequestStatus(request.id, status);
      if (result?.error) throw new Error(result.error);

      // Claimed and Expired keep the pickup attachments; delete them when leaving those statuses.
      const hasPickupAttachments =
        request.status === "Ready for Pickup" || request.status === "Claimed" || request.status === "Expired";
      const isReplacingExpiredPickupDetails = request.status === "Expired" && status === "Ready for Pickup";
      if (
        hasPickupAttachments &&
        ((status !== "Ready for Pickup" && status !== "Claimed") || isReplacingExpiredPickupDetails)
      ) {
        const pickupAttachments = request.pickupAttachments as MediaItem[];
        const keys = pickupAttachments.map((item) => item.key).filter(Boolean) as string[];
        await Promise.all(keys.map((key) => deleteFile(key)));
      }
      if (request.status === "Rejected" && status !== "Rejected") {
        const rejectionAttachments = request.rejectionAttachments as MediaItem[];
        const keys = rejectionAttachments.map((item) => item.key).filter(Boolean) as string[];
        await Promise.all(keys.map((key) => deleteFile(key)));
      }
    },
    onSuccess: (_data, status) => {
      queryClient.invalidateQueries({ queryKey: ["document-requests"] });
      toast.success(`Request marked as ${status}.`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to update status. Please try again.");
    },
  });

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
    changeStatus(status);
  }

  if (!isAdmin && !isOwnRequest) return null;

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
          <DropdownMenuItem onSelect={() => setViewOpen(true)}>
            <Eye />
            Submission Info
          </DropdownMenuItem>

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
                        disabled={status === request.status || isChangingStatus}
                        onSelect={() => handleStatusSelect(status)}
                      >
                        {status}
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
          )}

          {(isAdmin || request.status === "Pending") && (
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
              <Trash2 />
              Delete request
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ViewDocumentRequestDialog request={request} open={viewOpen} onOpenChange={setViewOpen} />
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
