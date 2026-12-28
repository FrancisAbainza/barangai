"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DocumentRequestPickupForm from "@/components/document-request/forms/document-request-pickup-form";
import { useSetDocumentRequestStatus } from "@/hooks/use-set-document-request-status";
import { defaultPickupMessage, ONLINE_SOFT_COPY_DELIVERY_METHOD } from "@/lib/pages/document-requests";
import type { DocumentRequest } from "@/db/schema";

interface AdminReadyForPickupDialogProps {
  request: DocumentRequest;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AdminReadyForPickupDialog({
  request,
  open,
  onOpenChange,
}: AdminReadyForPickupDialogProps) {
  const { saveStatus } = useSetDocumentRequestStatus(request, () => onOpenChange(false));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Pickup Details</DialogTitle>
        </DialogHeader>

        <DocumentRequestPickupForm
          isSoftCopy={request.receiveVia === ONLINE_SOFT_COPY_DELIVERY_METHOD}
          defaultValues={{ message: defaultPickupMessage(request) }}
          onSubmit={(data) => saveStatus({ status: "Ready for Pickup", ...data })}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
