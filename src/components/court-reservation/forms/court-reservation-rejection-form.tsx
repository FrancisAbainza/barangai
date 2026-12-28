"use client";

import type { ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  courtReservationRejectionFormSchema,
  CourtReservationRejectionFormValues,
} from "@/schemas/court-reservation-rejection-schema";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { Ban, Loader2 } from "lucide-react";
import FileUploadField from "@/components/file-upload-field";

interface CourtReservationRejectionFormProps {
  defaultValues?: Partial<CourtReservationRejectionFormValues>;
  onSubmit: (data: CourtReservationRejectionFormValues) => Promise<void>;
  onCancel?: () => void;
  // Shown beside the submit button.
  secondaryButton?: ReactNode;
}

const baseDefaults: CourtReservationRejectionFormValues = {
  reason: "",
  attachments: [],
};

export default function CourtReservationRejectionForm({
  defaultValues,
  onSubmit,
  onCancel,
  secondaryButton,
}: CourtReservationRejectionFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CourtReservationRejectionFormValues>({
    resolver: zodResolver(courtReservationRejectionFormSchema),
    defaultValues: { ...baseDefaults, ...defaultValues },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <Field data-invalid={!!errors.reason}>
          <FieldLabel htmlFor="reason">Reason</FieldLabel>
          <FieldDescription>Let the requester know why this reservation was rejected.</FieldDescription>
          <Textarea
            {...register("reason")}
            id="reason"
            placeholder="e.g. The uploaded GCash payment receipt is unreadable. Please resubmit a clearer copy."
            aria-invalid={!!errors.reason}
          />
          <FieldError errors={[errors.reason]} />
        </Field>

        <Controller
          name="attachments"
          control={control}
          render={({ field, fieldState }) => (
            <FileUploadField
              label="Attachments (optional)"
              description="Attach any supporting file for this rejection, if needed."
              files={field.value}
              onFilesChange={field.onChange}
              error={fieldState.error}
              maxFiles={5}
              accept={["images", "documents"]}
            />
          )}
        />

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
          {secondaryButton}
          <Button type="submit" variant="destructive" className="gap-2">
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Saving
              </>
            ) : (
              <>
                <Ban className="size-4" />
                Reject Reservation
              </>
            )}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
