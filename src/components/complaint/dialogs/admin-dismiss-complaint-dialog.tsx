"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ComplaintDismissalForm from "@/components/complaint/forms/complaint-dismissal-form";
import { useSetComplaintStatus } from "@/hooks/use-set-complaint-status";
import type { Complaint } from "@/db/schema";

interface AdminDismissComplaintDialogProps {
  complaint: Complaint;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AdminDismissComplaintDialog({
  complaint,
  open,
  onOpenChange,
}: AdminDismissComplaintDialogProps) {
  const { saveStatus } = useSetComplaintStatus(complaint, () => onOpenChange(false));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Dismissal Details</DialogTitle>
        </DialogHeader>

        <ComplaintDismissalForm
          onSubmit={({ reason, attachments }) => saveStatus({ status: "Dismissed", message: reason, attachments })}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
