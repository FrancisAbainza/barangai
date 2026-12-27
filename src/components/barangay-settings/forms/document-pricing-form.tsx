"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  documentRequestSettingsFormSchema,
  DocumentRequestSettingsFormValues,
} from "@/schemas/settings-schema";
import { ADDITIONAL_TRANSACTION_PURPOSES } from "@/schemas/additional-transactions-document-request-schema";
import { PAID_CLEARANCE_PURPOSES } from "@/schemas/clearance-document-request-schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Separator } from "@/components/ui/separator";
import { Loader2, Save } from "lucide-react";

interface DocumentPricingFormProps {
  defaultValues: DocumentRequestSettingsFormValues;
  onSubmit: (data: DocumentRequestSettingsFormValues) => Promise<void>;
}

export default function DocumentPricingForm({
  defaultValues,
  onSubmit,
}: DocumentPricingFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DocumentRequestSettingsFormValues>({
    resolver: zodResolver(documentRequestSettingsFormSchema),
    defaultValues,
  });
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <fieldset disabled={isSubmitting} className="space-y-4">
        <Field data-invalid={!!errors.gcashNumber}>
          <FieldLabel htmlFor="gcashNumber">GCash Number</FieldLabel>
          <FieldDescription>
            Shown to residents on payment-based document and court reservation requests.
          </FieldDescription>
          <Input
            {...register("gcashNumber")}
            id="gcashNumber"
            placeholder="e.g. 0917-123-4567"
            aria-invalid={!!errors.gcashNumber}
          />
          <FieldError errors={[errors.gcashNumber]} />
        </Field>

        <Field data-invalid={!!errors.gcashAccountName}>
          <FieldLabel htmlFor="gcashAccountName">GCash Account Name</FieldLabel>
          <FieldDescription>
            The full name registered on that GCash account. Residents see it too, and the AI compares it with the name
            on their receipts.
          </FieldDescription>
          <Input
            {...register("gcashAccountName")}
            id="gcashAccountName"
            placeholder="e.g. Juan Dela Cruz"
            aria-invalid={!!errors.gcashAccountName}
          />
          <FieldError errors={[errors.gcashAccountName]} />
        </Field>

        <Separator />
        <h3 className="text-sm font-semibold">Barangay Clearance Fees</h3>

        {PAID_CLEARANCE_PURPOSES.map((purpose) => (
          <Controller
            key={purpose}
            name={`clearancePurposeFees.${purpose}`}
            control={control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`fee-${purpose}`}>{purpose} Fee</FieldLabel>
                <Input
                  id={`fee-${purpose}`}
                  type="number"
                  min="0"
                  step="1"
                  value={field.value ?? ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    field.onChange(
                      value === "" || Number.isNaN(e.target.valueAsNumber)
                        ? null
                        : e.target.valueAsNumber
                    );
                  }}
                  aria-invalid={fieldState.invalid}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        ))}

        <Separator />
        <h3 className="text-sm font-semibold">Additional Transactions Fees</h3>
        {ADDITIONAL_TRANSACTION_PURPOSES.map((purpose) => (
          <Controller
            key={purpose}
            name={`additionalTransactionsPurposeFees.${purpose}`}
            control={control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`fee-${purpose}`}>{purpose} Fee</FieldLabel>
                <Input
                  id={`fee-${purpose}`}
                  type="number"
                  min="0"
                  step="1"
                  value={field.value ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    field.onChange(
                      value === "" || Number.isNaN(event.target.valueAsNumber)
                        ? null
                        : event.target.valueAsNumber
                    );
                  }}
                  aria-invalid={fieldState.invalid}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        ))}

        <div className="flex justify-end">
          <Button type="submit" className="gap-2">
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Saving
              </>
            ) : (
              <>
                <Save className="size-4" />
                Save Document Pricing
              </>
            )}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
