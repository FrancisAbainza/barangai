"use client";

import type { ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  complaintResolutionFormSchema,
  ComplaintResolutionFormValues,
} from "@/schemas/complaint-resolution-schema";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Loader2 } from "lucide-react";
import FileUploadField from "@/components/file-upload-field";

interface ComplaintResolutionFormProps {
  defaultValues?: Partial<ComplaintResolutionFormValues>;
  onSubmit: (data: ComplaintResolutionFormValues) => Promise<void>;
  onCancel?: () => void;
  // Shown beside the submit button.
  secondaryButton?: ReactNode;
}

const baseDefaults: ComplaintResolutionFormValues = {
  message: "",
  attachments: [],
};

export default function ComplaintResolutionForm({
  defaultValues,
  onSubmit,
  onCancel,
  secondaryButton,
}: ComplaintResolutionFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ComplaintResolutionFormValues>({
    resolver: zodResolver(complaintResolutionFormSchema),
    defaultValues: { ...baseDefaults, ...defaultValues },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <Field data-invalid={!!errors.message}>
          <FieldLabel htmlFor="message">Message</FieldLabel>
          <FieldDescription>Let the complainant know how this concern was resolved.</FieldDescription>
          <Textarea
            {...register("message")}
            id="message"
            placeholder="e.g. The reported issue has been addressed by barangay personnel."
            aria-invalid={!!errors.message}
          />
          <FieldError errors={[errors.message]} />
        </Field>

        <Controller
          name="attachments"
          control={control}
          render={({ field, fieldState }) => (
            <FileUploadField
              label="Attachments (optional)"
              description="Attach proof of resolution, if available."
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
          <Button type="submit" className="gap-2">
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Saving
              </>
            ) : (
              <>
                <CheckCircle2 className="size-4" />
                Mark as Resolved
              </>
            )}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
