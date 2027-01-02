"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import FileUploadField from "@/components/file-upload-field";
import type { MediaItem } from "@/components/file-uploader";
import ReceiptCheckResult from "@/components/receipt-check-result";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deleteRemovedFiles, uploadAddedFiles, type UploadPrefix } from "@/lib/storage";
import {
  excessRefundFormSchema,
  type ExcessRefund,
  type ExcessRefundFormInput,
  type ExcessRefundFormValues,
} from "@/schemas/excess-refund-schema";

interface RecordExcessRefundDialogProps {
  submission: { id: number; excessRefund: ExcessRefund | null; receiptIssues: string[] | null };
  uploadPrefix: UploadPrefix;
  // The first part of the query keys to load again.
  queryKey: string;
  // The domain's server action.
  record: (
    id: number,
    input: ExcessRefundFormValues,
    seenRefundedAt: string | null
  ) => Promise<{ error: string } | undefined>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function RecordExcessRefundDialog({ open, onOpenChange, ...props }: RecordExcessRefundDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{props.submission.excessRefund ? "Edit Excess Refund" : "Record Excess Refund"}</DialogTitle>
          <DialogDescription>
            For a resident who paid more than the amount due. Send the excess back first, then record it here. The
            portal doesn&apos;t send the money, and the status stays the same.
          </DialogDescription>
        </DialogHeader>
        <ExcessRefundForm {...props} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

// Inside the dialog's content, so it starts over each time the dialog opens.
function ExcessRefundForm({
  submission,
  uploadPrefix,
  queryKey,
  record,
  onClose,
}: Omit<RecordExcessRefundDialogProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const queryClient = useQueryClient();
  const { id, excessRefund, receiptIssues } = submission;

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ExcessRefundFormInput, unknown, ExcessRefundFormValues>({
    resolver: zodResolver(excessRefundFormSchema),
    defaultValues: {
      amount: excessRefund?.amount,
      receipt: (excessRefund?.receipt ?? []) as MediaItem[],
      note: excessRefund?.note ?? "",
    },
  });

  const { mutate: save, isPending } = useMutation({
    mutationFn: async (values: ExcessRefundFormValues) => {
      const savedReceipt = excessRefund?.receipt ?? [];
      const receipt = await uploadAddedFiles(values.receipt, uploadPrefix);

      const result = await record(id, { ...values, receipt }, excessRefund?.refundedAt ?? null);
      if (result?.error) {
        // The form still has the file, and uploads it again if the admin tries again.
        await deleteRemovedFiles(receipt, savedReceipt);
        throw new Error(result.error);
      }
      await deleteRemovedFiles(savedReceipt, receipt);
    },
    onSuccess: () => toast.success("Excess refund recorded."),
    onError: (error) => toast.error(error.message || "Failed to record the refund. Please try again."),
    // Also after an error, since the submission may have changed while it was open.
    onSettled: () => queryClient.invalidateQueries({ queryKey: [queryKey] }),
  });

  return (
    <form onSubmit={handleSubmit((values) => save(values, { onSuccess: onClose }))}>
      <fieldset disabled={isPending} className="min-w-0 space-y-4">
        {/* Has the amount on the receipt, if the AI saw that it was too much. */}
        <ReceiptCheckResult issues={receiptIssues} />

        <Field data-invalid={!!errors.amount}>
          <FieldLabel htmlFor="excess-refund-amount">Amount Returned</FieldLabel>
          <FieldDescription>Only the excess, not the whole payment.</FieldDescription>
          <Input
            {...register("amount", { valueAsNumber: true })}
            id="excess-refund-amount"
            type="number"
            min="0"
            step="0.01"
            placeholder="e.g. 120"
            aria-invalid={!!errors.amount}
          />
          <FieldError errors={[errors.amount]} />
        </Field>

        <Controller
          name="receipt"
          control={control}
          render={({ field, fieldState }) => (
            <FileUploadField
              label="Refund Receipt"
              description="The requester can see this in their submission."
              files={field.value}
              onFilesChange={field.onChange}
              error={fieldState.error}
              maxFiles={1}
              accept={["images", "documents"]}
            />
          )}
        />

        <Field data-invalid={!!errors.note}>
          <FieldLabel htmlFor="excess-refund-note">Note (optional)</FieldLabel>
          <Textarea
            {...register("note")}
            id="excess-refund-note"
            placeholder="e.g. We sent the excess to the GCash number you paid from."
            aria-invalid={!!errors.note}
          />
          <FieldError errors={[errors.note]} />
        </Field>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">
            {isPending ? <Loader2 className="animate-spin" /> : <Save />}
            {isPending ? "Saving" : "Save Refund"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
