"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ClearanceDocumentRequestFormValues } from "@/schemas/clearance-document-request-schema";
import ClearanceDocumentRequestForm from "../forms/clearance-document-request-form";
import { useDialogPrefill } from "@/hooks/use-dialog-param";
import { uploadFile } from "@/lib/storage";
import { createDocumentRequest } from "@/actions/document-requests";

interface ClearanceDocumentRequestDialogProps {
  documentName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ClearanceDocumentRequestDialog({
  documentName,
  open,
  onOpenChange,
}: ClearanceDocumentRequestDialogProps) {
  const queryClient = useQueryClient();
  const prefill = useDialogPrefill("clearance-request");

  const { mutateAsync: submitRequest } = useMutation({
    mutationFn: async (data: ClearanceDocumentRequestFormValues) => {
      const paymentReceipt = await Promise.all(
        data.paymentReceipt.map(async (item) => {
          if (!item.file) return item;
          const key = await uploadFile(item.file, "document-requests/payment-receipts");
          return { ...item, key, file: undefined };
        })
      );
      const supportingDocuments = await Promise.all(
        data.supportingDocuments.map(async (item) => {
          if (!item.file) return item;
          const key = await uploadFile(item.file, "document-requests/supporting-documents");
          return { ...item, key, file: undefined };
        })
      );
      const proofOfEligibility = await Promise.all(
        data.proofOfEligibility.map(async (item) => {
          if (!item.file) return item;
          const key = await uploadFile(item.file, "document-requests/eligibility-proofs");
          return { ...item, key, file: undefined };
        })
      );

      const result = await createDocumentRequest({
        documentType: "Barangay Clearance",
        purpose: data.purpose,
        paymentReceipt,
        supportingDocuments,
        proofOfEligibility,
        eligibleForFreeCertification: data.eligibleForFreeCertification,
        receiveVia: data.receiveVia,
        preferredClaimAt: new Date(data.preferredClaimAt),
      });
      return result?.error;
    },
    onSuccess: (error) => {
      if (error) {
        toast.error(error);
        return;
      }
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
          <DialogTitle>Request {documentName}</DialogTitle>
        </DialogHeader>

        <ClearanceDocumentRequestForm
          defaultValues={prefill as Partial<ClearanceDocumentRequestFormValues>}
          onSubmit={async (data) => {
            // onError already shows it, and an uncaught error opens Next.js's error screen in development.
            await submitRequest(data).catch(() => {});
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
