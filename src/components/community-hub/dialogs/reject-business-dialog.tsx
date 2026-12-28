"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import BusinessRejectionForm from "@/components/community-hub/forms/business-rejection-form";
import { useSetBusinessStatus } from "@/hooks/use-set-business-status";
import type { Business } from "@/db/schema";

interface RejectBusinessDialogProps {
  business: Business;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function RejectBusinessDialog({ business, open, onOpenChange }: RejectBusinessDialogProps) {
  const { saveStatus } = useSetBusinessStatus(business, () => onOpenChange(false));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Rejection Details</DialogTitle>
        </DialogHeader>

        <BusinessRejectionForm
          onSubmit={({ reason, attachments }) => saveStatus({ status: "Rejected", message: reason, attachments })}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
