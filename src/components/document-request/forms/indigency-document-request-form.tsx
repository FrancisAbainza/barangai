"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  indigencyDocumentRequestFormSchema,
  IndigencyDocumentRequestFormValues,
  INDIGENCY_REQUEST_PURPOSES,
  INDIGENCY_DELIVERY_METHODS,
} from "@/schemas/indigency-document-request-schema";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Send } from "lucide-react";
import { PICKUP_DELIVERY_METHOD } from "@/lib/pages/document-requests";
import PreferredClaimField from "./preferred-claim-field";
import FileUploadField from "@/components/file-upload-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface IndigencyDocumentRequestFormProps {
  defaultValues?: Partial<IndigencyDocumentRequestFormValues>;
  onSubmit: (data: IndigencyDocumentRequestFormValues) => Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
  submittingLabel?: string;
}

const baseDefaults: IndigencyDocumentRequestFormValues = {
  purpose: INDIGENCY_REQUEST_PURPOSES[0],
  otherPurpose: "",
  situationDescription: "",
  supportingDocuments: [],
  receiveVia: INDIGENCY_DELIVERY_METHODS[0],
  preferredClaimAt: "",
};

export default function IndigencyDocumentRequestForm({
  defaultValues,
  onSubmit,
  onCancel,
  submitLabel = "Submit Request",
  submittingLabel = "Submitting",
}: IndigencyDocumentRequestFormProps) {
  const {
    register,
    control,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<IndigencyDocumentRequestFormValues>({
    resolver: zodResolver(indigencyDocumentRequestFormSchema),
    defaultValues: { ...baseDefaults, ...defaultValues },
  });

  const purpose = watch("purpose");
  const receiveVia = watch("receiveVia");

  return (
    <form className="min-w-0" onSubmit={handleSubmit(onSubmit)}>
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <Controller
          name="purpose"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel>Purpose</FieldLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger aria-invalid={fieldState.invalid}>
                  <SelectValue placeholder="Select purpose" />
                </SelectTrigger>
                <SelectContent>
                  {INDIGENCY_REQUEST_PURPOSES.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        {purpose === "Other" && (
          <Field data-invalid={!!errors.otherPurpose}>
            <FieldLabel htmlFor="otherPurpose">Specify Purpose</FieldLabel>
            <Input
              {...register("otherPurpose")}
              id="otherPurpose"
              placeholder="Enter your purpose"
              aria-invalid={!!errors.otherPurpose}
            />
            <FieldError errors={[errors.otherPurpose]} />
          </Field>
        )}

        <Field data-invalid={!!errors.situationDescription}>
          <FieldLabel htmlFor="situationDescription">
            Brief Description of the Situation
          </FieldLabel>
          <Textarea
            {...register("situationDescription")}
            id="situationDescription"
            placeholder="Briefly describe your situation"
            aria-invalid={!!errors.situationDescription}
          />
          <FieldError errors={[errors.situationDescription]} />
        </Field>

        <Controller
          name="supportingDocuments"
          control={control}
          render={({ field, fieldState }) => (
            <FileUploadField
              label="Supporting Documents (Optional)"
              description="Attach any documents that may help support your request. Images or documents, up to 5 files."
              files={field.value}
              onFilesChange={field.onChange}
              error={fieldState.error}
            />
          )}
        />

        <Controller
          name="receiveVia"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel>Receive Document Via</FieldLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger aria-invalid={fieldState.invalid}>
                  <SelectValue placeholder="Select delivery method" />
                </SelectTrigger>
                <SelectContent>
                  {INDIGENCY_DELIVERY_METHODS.map((method) => (
                    <SelectItem key={method} value={method}>
                      {method}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        {receiveVia === PICKUP_DELIVERY_METHOD && (
          <Controller
            name="preferredClaimAt"
            control={control}
            render={({ field, fieldState }) => (
              <PreferredClaimField
                value={field.value}
                onChange={field.onChange}
                error={fieldState.error}
              />
            )}
          />
        )}

        <div className="flex justify-end gap-2">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" className="gap-2">
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {submittingLabel}
              </>
            ) : (
              <>
                <Send className="size-4" />
                {submitLabel}
              </>
            )}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
