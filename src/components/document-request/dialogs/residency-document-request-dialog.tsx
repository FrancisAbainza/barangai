"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ResidencyDocumentRequestFormValues } from "@/schemas/residency-document-request-schema";
import ResidencyDocumentRequestForm from "../forms/residency-document-request-form";
import { useDialogPrefill } from "@/hooks/use-dialog-param";
import { uploadFile } from "@/lib/storage";
import { createDocumentRequest } from "@/actions/document-requests";

interface ResidencyDocumentRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ResidencyDocumentRequestDialog({
  open,
  onOpenChange,
}: ResidencyDocumentRequestDialogProps) {
  const queryClient = useQueryClient();
  const prefill = useDialogPrefill("residency-request");

  const { mutateAsync: submitRequest } = useMutation({
    mutationFn: async (data: ResidencyDocumentRequestFormValues) => {
      const supportingDocuments = await Promise.all(
        data.supportingDocuments.map(async (item) => {
          if (!item.file) return item;
          const key = await uploadFile(item.file, "document-requests/supporting-documents");
          return { ...item, key, file: undefined };
        })
      );

      await createDocumentRequest({
        documentType: "Certificate of Residency",
        purpose: data.purpose,
        otherPurpose: data.otherPurpose,
        supportingDocuments,
        receiveVia: data.receiveVia,
        preferredClaimAt: new Date(data.preferredClaimAt),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["document-requests"] });
      toast.success("Request submitted successfully.");
      onOpenChange(false);
    },
    onError: () => {
      toast.error("Failed to submit request. Please try again.");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Request Certificate of Residency</DialogTitle>
        </DialogHeader>

        <ResidencyDocumentRequestForm
          defaultValues={prefill as Partial<ResidencyDocumentRequestFormValues>}
          onSubmit={submitRequest}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
