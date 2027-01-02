"use client";

import type { FieldError as FormFieldError } from "react-hook-form";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DEFAULT_WALK_IN_PAYMENT,
  OFFICIAL_RECEIPT_NUMBER_MAX_LENGTH,
  type WalkInPayment,
  type WalkInPaymentMethod,
} from "@/schemas/walk-in-schema";

interface WalkInPaymentFieldsProps {
  value: WalkInPayment | undefined;
  onChange: (payment: WalkInPayment) => void;
  methods: readonly WalkInPaymentMethod[];
  error?: FormFieldError;
}

// How a walk-in resident paid. The form shows its GCash upload itself when that's the method.
export default function WalkInPaymentFields({
  value = DEFAULT_WALK_IN_PAYMENT,
  onChange,
  methods,
  error,
}: WalkInPaymentFieldsProps) {
  return (
    <>
      <Field>
        <FieldLabel htmlFor="walk-in-payment-method">Payment Method</FieldLabel>
        <Select
          value={value.method}
          onValueChange={(method) => onChange({ ...value, method: method as WalkInPaymentMethod })}
        >
          <SelectTrigger id="walk-in-payment-method">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {methods.map((method) => (
              <SelectItem key={method} value={method}>
                {method}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      {value.method === "Cash" && (
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor="official-receipt-number">Official Receipt Number</FieldLabel>
          <Input
            id="official-receipt-number"
            value={value.officialReceiptNumber}
            onChange={(event) => onChange({ ...value, officialReceiptNumber: event.target.value })}
            maxLength={OFFICIAL_RECEIPT_NUMBER_MAX_LENGTH}
            placeholder="From the receipt you issued"
            autoComplete="off"
            aria-invalid={!!error}
          />
          <FieldError errors={[error]} />
        </Field>
      )}
    </>
  );
}
