"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import {
  getClearanceDocumentRequestFormSchema,
  ClearanceDocumentRequestFormValues,
  CLEARANCE_PURPOSES,
  CLEARANCE_DELIVERY_METHODS,
  isBusinessClearancePurpose,
  isClearanceFeeWaived,
  isFreeClearancePurpose,
  normalizeClearanceRequestValues,
  isPaidClearancePurpose,
} from "@/schemas/clearance-document-request-schema";
import { DEFAULT_GCASH_ACCOUNT_NAME, DEFAULT_GCASH_NUMBER } from "@/lib/barangay-data";
import {
  DEFAULT_CLEARANCE_PURPOSE_FEES,
  formatDocumentRequestFee,
  PICKUP_DELIVERY_METHOD,
} from "@/lib/pages/document-requests";
import { getBarangaySettings } from "@/actions/settings";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Loader2, Send } from "lucide-react";
import FileUploadField from "@/components/file-upload-field";
import WalkInPaymentFields from "@/components/walk-in/walk-in-payment-fields";
import { WALK_IN_PAYMENT_METHODS } from "@/schemas/walk-in-schema";
import ReceiptReadingNotice from "@/components/receipt-reading-notice";
import { useReceiptReading } from "@/hooks/use-receipt-reading";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ClearanceDocumentRequestFormProps {
  // For an admin encoding a resident who came in person.
  isWalkIn?: boolean;
  // The request being edited, whose own receipt can be added again.
  requestId?: number;
  defaultValues?: Partial<ClearanceDocumentRequestFormValues>;
  onSubmit: (data: ClearanceDocumentRequestFormValues) => Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
  submittingLabel?: string;
}

const baseDefaults: ClearanceDocumentRequestFormValues = {
  purpose: CLEARANCE_PURPOSES[0],
  paymentReceipt: [],
  eligibleForFreeCertification: false,
  supportingDocuments: [],
  proofOfEligibility: [],
  receiveVia: CLEARANCE_DELIVERY_METHODS[0],
};

export default function ClearanceDocumentRequestForm({
  isWalkIn = false,
  requestId,
  defaultValues,
  onSubmit,
  onCancel,
  submitLabel = "Submit Request",
  submittingLabel = "Submitting",
}: ClearanceDocumentRequestFormProps) {
  const {
    control,
    watch,
    setValue,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<ClearanceDocumentRequestFormValues>({
    resolver: zodResolver(getClearanceDocumentRequestFormSchema(isWalkIn)),
    defaultValues: normalizeClearanceRequestValues({ ...baseDefaults, ...defaultValues }),
  });

  const purpose = watch("purpose");
  const canClaimFreeCertification = isPaidClearancePurpose(purpose);
  const eligibleForFreeCertification =
    canClaimFreeCertification && watch("eligibleForFreeCertification");
  const feeIsWaived = isClearanceFeeWaived(purpose, eligibleForFreeCertification);
  const isPickup = watch("receiveVia") === PICKUP_DELIVERY_METHOD;
  const walkInPayment = watch("walkInPayment");
  const needsReceipt = !feeIsWaived && (!isWalkIn || walkInPayment?.method === "GCash");

  const { data: settings } = useQuery({
    queryKey: ["barangay-settings"],
    queryFn: () => getBarangaySettings(),
  });
  const gcashNumber = settings?.gcashNumber ?? DEFAULT_GCASH_NUMBER;
  const gcashAccountName = settings?.gcashAccountName ?? DEFAULT_GCASH_ACCOUNT_NAME;
  const purposeFees = {
    ...DEFAULT_CLEARANCE_PURPOSE_FEES,
    ...settings?.clearancePurposeFees,
  };
  const receipt = useReceiptReading(
    { amountDue: purposeFees[purpose as keyof typeof purposeFees] ?? 0, gcashNumber, gcashAccountName },
    requestId ? { type: "document-request", id: requestId } : undefined
  );

  const feeLabel = (option: string) => {
    if (isFreeClearancePurpose(option)) return "Free";
    const fee = purposeFees[option as keyof typeof purposeFees];
    return typeof fee === "number" ? formatDocumentRequestFee(fee) : "Fee unavailable";
  };

  return (
    <form
      className="min-w-0"
      onSubmit={handleSubmit(async (data) => {
        if (needsReceipt && receipt.error) return;
        await onSubmit(normalizeClearanceRequestValues(data));
      })}
    >
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <Controller
          name="purpose"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel>Purpose</FieldLabel>
              <Select
                value={field.value}
                onValueChange={(value) => {
                  field.onChange(value);
                  if (!isPaidClearancePurpose(value)) {
                    setValue("eligibleForFreeCertification", false);
                    setValue("proofOfEligibility", []);
                  }
                }}
              >
                <SelectTrigger aria-invalid={fieldState.invalid}>
                  <SelectValue placeholder="Select purpose" />
                </SelectTrigger>
                <SelectContent>
                  {CLEARANCE_PURPOSES.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option} — {eligibleForFreeCertification ? "Free" : feeLabel(option)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>
                Amount due: {feeIsWaived ? "Free" : feeLabel(purpose)}
              </FieldDescription>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        {canClaimFreeCertification && (
          <Controller
            name="eligibleForFreeCertification"
            control={control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel>
                  {isWalkIn ? "Is the resident eligible for a free certification?" : "Are you eligible for a free certification?"}
                </FieldLabel>
                <FieldDescription>
                  Free certification is available for PWDs, Senior Citizens, 4Ps beneficiaries,
                  Solo Parents, and Pregnant Women.
                </FieldDescription>
                <Select
                  value={field.value ? "yes" : "no"}
                  onValueChange={(value) => field.onChange(value === "yes")}
                >
                  <SelectTrigger aria-invalid={fieldState.invalid}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no">No</SelectItem>
                    <SelectItem value="yes">Yes</SelectItem>
                  </SelectContent>
                </Select>
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        )}

        {eligibleForFreeCertification && (
          <Controller
            name="proofOfEligibility"
            control={control}
            render={({ field, fieldState }) => (
              <FileUploadField
                label={`Proof of Eligibility (${isWalkIn ? "Optional" : "Required"})`}
                description="Upload proof such as a PWD ID, Senior Citizen ID, 4Ps certificate, Solo Parent ID, or proof of pregnancy. Images or documents, up to 5 files."
                files={field.value}
                onFilesChange={field.onChange}
                error={fieldState.error}
              />
            )}
          />
        )}

        <Controller
          name="supportingDocuments"
          control={control}
          render={({ field, fieldState }) => (
            <FileUploadField
              label={
                <>
                  Supporting Documents
                  {isBusinessClearancePurpose(purpose) && !isWalkIn ? (
                    " (Required)"
                  ) : (
                    <span className="font-normal text-muted-foreground"> (Optional)</span>
                  )}
                </>
              }
              description={
                isBusinessClearancePurpose(purpose)
                  ? "Upload a photocopy of your lease contract and your DTI or SEC registration. Images or documents, up to 5 files."
                  : "Attach any documents that may help review your request. Images or documents, up to 5 files."
              }
              files={field.value}
              onFilesChange={field.onChange}
              error={fieldState.error}
            />
          )}
        />

        {/* Walk-ins pick theirs up. */}
        {!isWalkIn && (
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
                    {CLEARANCE_DELIVERY_METHODS.map((method) => (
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
        )}

        {isWalkIn && !feeIsWaived && (
          <Controller
            name="walkInPayment"
            control={control}
            render={({ field, fieldState }) => (
              <WalkInPaymentFields
                value={field.value}
                onChange={field.onChange}
                methods={WALK_IN_PAYMENT_METHODS}
                error={fieldState.error}
              />
            )}
          />
        )}

        {needsReceipt && (
          <Controller
            name="paymentReceipt"
            control={control}
            render={({ field, fieldState }) => (
              <FileUploadField
                label={
                  <>
                    Payment Receipt (GCash Only)
                    {isPickup && !isWalkIn && (
                      <span className="font-normal text-muted-foreground"> (optional)</span>
                    )}
                  </>
                }
                description={`Send the exact amount due to GCash ${gcashNumber} (${gcashAccountName}), then upload a screenshot of the whole receipt.${isPickup && !isWalkIn ? " For pickups, you can also pay when you claim the document." : ""}`}
                files={field.value}
                onFilesChange={(files) => {
                  field.onChange(files);
                  receipt.readAddedReceipt(files);
                }}
                error={receipt.error ?? fieldState.error}
                maxFiles={1}
                accept={["images"]}
              />
            )}
          />
        )}

        {needsReceipt && <ReceiptReadingNotice receipt={receipt} />}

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
