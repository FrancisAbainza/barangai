"use client";

import type { ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  getDocumentRequestPickupFormSchema,
  DocumentRequestPickupFormValues,
} from "@/schemas/document-request-pickup-schema";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Send } from "lucide-react";
import FileUploadField from "@/components/file-upload-field";

interface DocumentRequestPickupFormProps {
  isSoftCopy: boolean;
  defaultValues?: Partial<DocumentRequestPickupFormValues>;
  onSubmit: (data: DocumentRequestPickupFormValues) => Promise<void>;
  onCancel?: () => void;
  // Shown beside the submit button.
  secondaryButton?: ReactNode;
}

const baseDefaults: DocumentRequestPickupFormValues = {
  message: "",
  attachments: [],
};

export default function DocumentRequestPickupForm({
  isSoftCopy,
  defaultValues,
  onSubmit,
  onCancel,
  secondaryButton,
}: DocumentRequestPickupFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DocumentRequestPickupFormValues>({
    resolver: zodResolver(getDocumentRequestPickupFormSchema(isSoftCopy)),
    defaultValues: { ...baseDefaults, ...defaultValues },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <Field data-invalid={!!errors.message}>
          <FieldLabel htmlFor="message">Message</FieldLabel>
          <FieldDescription>
            Let the requester know their document is ready{!isSoftCopy && " for pickup"}.
          </FieldDescription>
          <Textarea
            {...register("message")}
            id="message"
            placeholder="e.g. Your document is ready for pickup at the Barangay Hall."
            aria-invalid={!!errors.message}
          />
          <FieldError errors={[errors.message]} />
        </Field>

        <Controller
          name="attachments"
          control={control}
          render={({ field, fieldState }) => (
            <FileUploadField
              label={isSoftCopy ? "Soft Copy" : "Attachments (optional)"}
              description={
                isSoftCopy
                  ? "Upload the document. The requester opens it from their request."
                  : "Upload a soft copy of the requested document, if available."
              }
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
          <Button type="submit" className="gap-2">
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Saving
              </>
            ) : (
              <>
                <Send className="size-4" />
                Mark as Ready for Pickup
              </>
            )}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
