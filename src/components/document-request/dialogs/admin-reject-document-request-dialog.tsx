"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DocumentRequestRejectionForm from "@/components/document-request/forms/document-request-rejection-form";
import { useSetDocumentRequestStatus } from "@/hooks/use-set-document-request-status";
import type { DocumentRequest } from "@/db/schema";

interface AdminRejectDocumentRequestDialogProps {
  request: DocumentRequest;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AdminRejectDocumentRequestDialog({
  request,
  open,
  onOpenChange,
}: AdminRejectDocumentRequestDialogProps) {
  const { saveStatus } = useSetDocumentRequestStatus(request, () => onOpenChange(false));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Rejection Details</DialogTitle>
        </DialogHeader>

        <DocumentRequestRejectionForm
          onSubmit={({ reason, attachments }) =>
            saveStatus({ status: "Rejected", message: reason, attachments })
          }
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
