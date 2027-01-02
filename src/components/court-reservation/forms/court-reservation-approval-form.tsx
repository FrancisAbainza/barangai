"use client";

import type { ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarCheck, Loader2 } from "lucide-react";
import FileUploadField from "@/components/file-upload-field";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { CourtReservation } from "@/db/schema";
import { defaultApprovalMessage } from "@/lib/pages/court-reservations";
import {
  courtReservationApprovalFormSchema,
  type CourtReservationApprovalFormValues,
} from "@/schemas/court-reservation-approval-schema";

interface CourtReservationApprovalFormProps {
  reservation: CourtReservation;
  onSubmit: (data: CourtReservationApprovalFormValues) => Promise<void>;
  onCancel?: () => void;
  // Shown beside the submit button.
  secondaryButton?: ReactNode;
}

export default function CourtReservationApprovalForm({
  reservation,
  onSubmit,
  onCancel,
  secondaryButton,
}: CourtReservationApprovalFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CourtReservationApprovalFormValues>({
    resolver: zodResolver(courtReservationApprovalFormSchema),
    defaultValues: { message: defaultApprovalMessage(reservation), attachments: [] },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <p className="text-sm text-muted-foreground">
          Confirms the reservation. Check the payment in Reservation Info first.
        </p>

        <Field data-invalid={!!errors.message}>
          <FieldLabel htmlFor="approval-message">Message</FieldLabel>
          <FieldDescription>
            Let the requester know it&apos;s approved. If they paid too much and you sent back the excess, mention the
            amount.
          </FieldDescription>
          <Textarea {...register("message")} id="approval-message" aria-invalid={!!errors.message} />
          <FieldError errors={[errors.message]} />
        </Field>

        <Controller
          name="attachments"
          control={control}
          render={({ field, fieldState }) => (
            <FileUploadField
              label="Attachments (optional)"
              description="For example, the receipt of the excess you sent back."
              files={field.value}
              onFilesChange={field.onChange}
              error={fieldState.error}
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
          <Button type="submit">
            {isSubmitting ? <Loader2 className="animate-spin" /> : <CalendarCheck />}
            {isSubmitting ? "Saving" : "Approve Reservation"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
