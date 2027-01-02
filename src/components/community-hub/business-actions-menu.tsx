"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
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
import type { BusinessWithOwner } from "@/actions/business";
import { businessStatusEnum, type Business } from "@/db/schema";
import { isAdminRole, isSuperAdminRole } from "@/lib/roles";
import { useSetBusinessStatus } from "@/hooks/use-set-business-status";
import ViewSubmissionDialog from "@/components/community-hub/dialogs/view-submission-dialog";
import { isWalkInId } from "@/lib/walk-in-id";
import EditBusinessDialog from "@/components/community-hub/dialogs/edit-business-dialog";
import DeleteBusinessDialog from "@/components/community-hub/dialogs/delete-business-dialog";
import RejectBusinessDialog from "@/components/community-hub/dialogs/reject-business-dialog";
import RecordAuditLogsDialog from "@/components/audit-logs/record-audit-logs-dialog";

export default function BusinessActionsMenu({
  business,
  showSubmissionInfo = false,
}: {
  business: BusinessWithOwner;
  // For the cards, since clicking one opens the public view. Clicking a table row opens it already.
  showSubmissionInfo?: boolean;
}) {
  const [viewOpen, setViewOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [auditLogsOpen, setAuditLogsOpen] = useState(false);

  const { user } = useUser();
  const isAdmin = isAdminRole(user?.publicMetadata?.role as string | undefined);
  const isSuperAdmin = isSuperAdminRole(user?.publicMetadata?.role as string | undefined);
  const isOwnBusiness = business.ownerId === user?.id;
  // A walk-in owner without an account can't edit it themselves.
  const canEdit = isOwnBusiness || (isAdmin && isWalkInId(business.ownerId));

  const { saveStatus, isSaving } = useSetBusinessStatus(business);

  function handleStatusSelect(status: Business["status"]) {
    if (status === "Rejected") {
      setRejectOpen(true);
      return;
    }
    saveStatus({ status });
  }

  if (!isAdmin && !isOwnBusiness) return null;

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
          {showSubmissionInfo && (
            <DropdownMenuItem onSelect={() => setViewOpen(true)}>
              <Eye />
              Submission Info
            </DropdownMenuItem>
          )}

          {isSuperAdmin && (
            <DropdownMenuItem onSelect={() => setAuditLogsOpen(true)}>
              <ScrollText />
              Audit Logs
            </DropdownMenuItem>
          )}

          {canEdit && (
            <DropdownMenuItem onSelect={() => setEditOpen(true)}>
              <Pencil />
              Edit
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
                  {businessStatusEnum.enumValues.map((status) => (
                    <DropdownMenuItem
                      key={status}
                      disabled={status === business.status || isSaving}
                      onSelect={() => handleStatusSelect(status)}
                    >
                      {status}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
          )}

          <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
            <Trash2 />
            Delete business
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {showSubmissionInfo && (
        <ViewSubmissionDialog business={business} open={viewOpen} onOpenChange={setViewOpen} />
      )}
      {canEdit && (
        <EditBusinessDialog business={business} open={editOpen} onOpenChange={setEditOpen} />
      )}
      <DeleteBusinessDialog business={business} open={deleteOpen} onOpenChange={setDeleteOpen} />
      {isAdmin && <RejectBusinessDialog business={business} open={rejectOpen} onOpenChange={setRejectOpen} />}
      {isSuperAdmin && (
        <RecordAuditLogsDialog
          entityType="business"
          entityId={business.id}
          open={auditLogsOpen}
          onOpenChange={setAuditLogsOpen}
        />
      )}
    </>
  );
}
