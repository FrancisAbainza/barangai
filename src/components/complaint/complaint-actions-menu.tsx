"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, ListChecks, ListX, MoreHorizontal, Pencil, ScrollText, Trash2 } from "lucide-react";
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
import { unfollowComplaint, type ComplaintWithComplainant } from "@/actions/complaints";
import { complaintStatusEnum, type Complaint } from "@/db/schema";
import { isAdminRole, isSuperAdminRole } from "@/lib/roles";
import { useSetComplaintStatus } from "@/hooks/use-set-complaint-status";
import ViewComplaintDialog from "@/components/complaint/dialogs/view-complaint-dialog";
import DeleteComplaintDialog from "@/components/complaint/dialogs/delete-complaint-dialog";
import AdminResolveComplaintDialog from "@/components/complaint/dialogs/admin-resolve-complaint-dialog";
import AdminDismissComplaintDialog from "@/components/complaint/dialogs/admin-dismiss-complaint-dialog";
import RecordAuditLogsDialog from "@/components/audit-logs/record-audit-logs-dialog";
import EditComplaintDialog from "@/components/complaint/dialogs/edit-complaint-dialog";

export default function ComplaintActionsMenu({
  complaint,
}: {
  complaint: ComplaintWithComplainant;
}) {
  const [viewOpen, setViewOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [dismissOpen, setDismissOpen] = useState(false);
  const [auditLogsOpen, setAuditLogsOpen] = useState(false);
  const queryClient = useQueryClient();

  const { user } = useUser();
  const isAdmin = isAdminRole(user?.publicMetadata?.role as string | undefined);
  const isSuperAdmin = isSuperAdminRole(user?.publicMetadata?.role as string | undefined);
  const isOwnComplaint = complaint.complainantId === user?.id;

  const { saveStatus, isSaving } = useSetComplaintStatus(complaint);


  const { mutate: unfollow, isPending: isUnfollowing } = useMutation({
    mutationFn: () => unfollowComplaint(complaint.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["complaints"] });
      toast.success("Complaint removed from My Complaints.");
    },
    onError: () => {
      toast.error("Failed to remove the complaint. Please try again.");
    },
  });

  function handleStatusSelect(status: Complaint["status"]) {
    if (status === "Resolved") {
      setResolveOpen(true);
      return;
    }
    if (status === "Dismissed") {
      setDismissOpen(true);
      return;
    }
    saveStatus({ status });
  }

  if (!isAdmin && !isOwnComplaint && !complaint.isFollowing) return null;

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

          {isOwnComplaint && complaint.status === "Pending" && (
            <DropdownMenuItem onSelect={() => setEditOpen(true)}>
              <Pencil />
              Edit complaint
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
                  {complaintStatusEnum.enumValues.map((status) => (
                    <DropdownMenuItem
                      key={status}
                      disabled={status === complaint.status || isSaving}
                      onSelect={() => handleStatusSelect(status)}
                    >
                      {status}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
          )}

          {/* Residents can't delete a complaint others follow, since it'd vanish from their My Complaints. */}
          {(isAdmin || (isOwnComplaint && complaint.status === "Pending" && complaint.followerCount === 0)) && (
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
              <Trash2 />
              Delete complaint
            </DropdownMenuItem>
          )}

          {complaint.isFollowing && (
            <DropdownMenuItem variant="destructive" disabled={isUnfollowing} onSelect={() => unfollow()}>
              <ListX />
              Remove from My Complaints
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ViewComplaintDialog complaint={complaint} open={viewOpen} onOpenChange={setViewOpen} />
      {isOwnComplaint && complaint.status === "Pending" && (
        <EditComplaintDialog complaint={complaint} open={editOpen} onOpenChange={setEditOpen} />
      )}
      <DeleteComplaintDialog complaint={complaint} open={deleteOpen} onOpenChange={setDeleteOpen} />
      {isAdmin && (
        <>
          <AdminResolveComplaintDialog complaint={complaint} open={resolveOpen} onOpenChange={setResolveOpen} />
          <AdminDismissComplaintDialog complaint={complaint} open={dismissOpen} onOpenChange={setDismissOpen} />
        </>
      )}
      {isSuperAdmin && (
        <RecordAuditLogsDialog
          entityType="complaint"
          entityId={complaint.id}
          open={auditLogsOpen}
          onOpenChange={setAuditLogsOpen}
        />
      )}
    </>
  );
}
