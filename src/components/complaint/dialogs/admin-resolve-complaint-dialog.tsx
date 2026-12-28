"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ComplaintResolutionForm from "@/components/complaint/forms/complaint-resolution-form";
import { useSetComplaintStatus } from "@/hooks/use-set-complaint-status";
import type { Complaint } from "@/db/schema";

interface AdminResolveComplaintDialogProps {
  complaint: Complaint;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AdminResolveComplaintDialog({
  complaint,
  open,
  onOpenChange,
}: AdminResolveComplaintDialogProps) {
  const { saveStatus } = useSetComplaintStatus(complaint, () => onOpenChange(false));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Resolution Details</DialogTitle>
        </DialogHeader>

        <ComplaintResolutionForm
          onSubmit={(data) => saveStatus({ status: "Resolved", ...data })}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
