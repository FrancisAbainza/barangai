"use client";

import type { ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Undo2 } from "lucide-react";
import FileUploadField from "@/components/file-upload-field";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { CourtReservation } from "@/db/schema";
import { formatFee } from "@/lib/pages/court-reservations";
import {
  courtReservationRefundFormSchema,
  type CourtReservationRefundFormValues,
} from "@/schemas/court-reservation-refund-schema";

interface CourtReservationRefundFormProps {
  reservation: CourtReservation;
  onSubmit: (data: CourtReservationRefundFormValues) => Promise<void>;
  onCancel?: () => void;
  // Shown beside the submit button.
  secondaryButton?: ReactNode;
}

export default function CourtReservationRefundForm({
  reservation,
  onSubmit,
  onCancel,
  secondaryButton,
}: CourtReservationRefundFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CourtReservationRefundFormValues>({
    resolver: zodResolver(courtReservationRefundFormSchema),
    defaultValues: { receipt: [], note: "" },
  });

  const isCash = !!reservation.officialReceiptNumber;
  const isCancelling = reservation.status === "Pending" || reservation.status === "Approved";

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <p className="text-sm text-muted-foreground">
          {isCash
            ? `Return ${formatFee(Number(reservation.totalAmount))} in cash to the requester first, then upload a photo of the signed refund slip here.`
            : `Send ${formatFee(Number(reservation.totalAmount))} back to the requester first, then upload the receipt here. The portal doesn't send the money.`}
          {isCancelling && " This also cancels the reservation, so its time can be reserved again."}
        </p>

        <Controller
          name="receipt"
          control={control}
          render={({ field, fieldState }) => (
            <FileUploadField
              label="Refund Receipt"
              description="The requester can see this in their reservation."
              files={field.value}
              onFilesChange={field.onChange}
              error={fieldState.error}
              maxFiles={1}
              accept={["images", "documents"]}
            />
          )}
        />

        <Field data-invalid={!!errors.note}>
          <FieldLabel htmlFor="refund-note">Note (optional)</FieldLabel>
          <FieldDescription>Let the requester know why it was refunded, or how you sent the money.</FieldDescription>
          <Textarea
            {...register("note")}
            id="refund-note"
            placeholder="e.g. The court is needed for a barangay event on this date. We sent the refund to your GCash number."
            aria-invalid={!!errors.note}
          />
          <FieldError errors={[errors.note]} />
        </Field>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
          {secondaryButton}
          <Button type="submit">
            {isSubmitting ? <Loader2 className="animate-spin" /> : <Undo2 />}
            {isSubmitting ? "Saving" : "Mark as Refunded"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
