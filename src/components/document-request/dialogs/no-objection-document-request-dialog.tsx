"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { NoObjectionDocumentRequestFormValues } from "@/schemas/no-objection-document-request-schema";
import NoObjectionDocumentRequestForm from "../forms/no-objection-document-request-form";
import { useDialogPrefill } from "@/hooks/use-dialog-param";
import { uploadFile } from "@/lib/storage";
import { createDocumentRequest } from "@/actions/document-requests";

interface NoObjectionDocumentRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function NoObjectionDocumentRequestDialog({
  open,
  onOpenChange,
}: NoObjectionDocumentRequestDialogProps) {
  const queryClient = useQueryClient();
  const prefill = useDialogPrefill("no-objection-request");

  const { mutateAsync: submitRequest } = useMutation({
    mutationFn: async (data: NoObjectionDocumentRequestFormValues) => {
      const supportingDocuments = await Promise.all(
        data.supportingDocuments.map(async (item) => {
          if (!item.file) return item;
          const key = await uploadFile(item.file, "document-requests/supporting-documents");
          return { ...item, key, file: undefined };
        })
      );

      await createDocumentRequest({
        documentType: "Certificate of No Objection",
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
          <DialogTitle>Request Certificate of No Objection</DialogTitle>
        </DialogHeader>

        <NoObjectionDocumentRequestForm
          defaultValues={prefill as Partial<NoObjectionDocumentRequestFormValues>}
          onSubmit={submitRequest}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
