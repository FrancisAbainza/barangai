"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { IndigencyDocumentRequestFormValues } from "@/schemas/indigency-document-request-schema";
import IndigencyDocumentRequestForm from "../forms/indigency-document-request-form";
import { useDialogPrefill } from "@/hooks/use-dialog-param";
import { uploadFile } from "@/lib/storage";
import { createDocumentRequest } from "@/actions/document-requests";

interface IndigencyDocumentRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function IndigencyDocumentRequestDialog({
  open,
  onOpenChange,
}: IndigencyDocumentRequestDialogProps) {
  const queryClient = useQueryClient();
  const prefill = useDialogPrefill("indigency-request");

  const { mutateAsync: submitRequest } = useMutation({
    mutationFn: async (data: IndigencyDocumentRequestFormValues) => {
      const supportingDocuments = await Promise.all(
        data.supportingDocuments.map(async (item) => {
          if (!item.file) return item;
          const key = await uploadFile(item.file, "document-requests/supporting-documents");
          return { ...item, key, file: undefined };
        })
      );

      const result = await createDocumentRequest({
        documentType: "Certificate of Indigency",
        purpose: data.purpose,
        otherPurpose: data.otherPurpose,
        situationDescription: data.situationDescription,
        supportingDocuments,
        receiveVia: data.receiveVia,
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
          <DialogTitle>Request Certificate of Indigency</DialogTitle>
        </DialogHeader>

        <IndigencyDocumentRequestForm
          defaultValues={prefill as Partial<IndigencyDocumentRequestFormValues>}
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
