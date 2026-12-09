import z from "zod";
import { checkPreferredClaimAt } from "@/schemas/preferred-claim-schema";
import type { MediaItem } from "@/components/file-uploader";
import { ONLINE_SOFT_COPY_DELIVERY_METHOD } from "@/lib/pages/document-requests";

// Paid purposes have admin-editable fees in barangay_settings; free purposes are always ₱0.
export const PAID_CLEARANCE_PURPOSES = [
  "Clearance for Local Employment",
  "Bank / Loan Requirements",
  "Business Clearance - Small Business",
  "Business Clearance - Medium Business",
  "Business Clearance - Large Business",
] as const;

export const FREE_CLEARANCE_PURPOSES = [
  "Scholarship",
  "Financial Support",
  "Hospital Support",
  "PAO (Public Attorney's Office)",
] as const;

export const CLEARANCE_PURPOSES = [...PAID_CLEARANCE_PURPOSES, ...FREE_CLEARANCE_PURPOSES] as const;

export type ClearancePurposeFees = Record<(typeof PAID_CLEARANCE_PURPOSES)[number], number>;

export function isPaidClearancePurpose(purpose: string): boolean {
  return (PAID_CLEARANCE_PURPOSES as readonly string[]).includes(purpose);
}

export function isBusinessClearancePurpose(purpose: string): boolean {
  return purpose.startsWith("Business Clearance - ");
}

export function isFreeClearancePurpose(purpose: string): boolean {
  return (FREE_CLEARANCE_PURPOSES as readonly string[]).includes(purpose);
}

export function isClearanceFeeWaived(purpose: string, eligibleForFreeCertification: boolean) {
  return isFreeClearancePurpose(purpose) || eligibleForFreeCertification;
}

export const CLEARANCE_DELIVERY_METHODS = ["Pickup at Barangay Hall", "Online Soft Copy"] as const;

export const clearanceDocumentRequestFormSchema = z
  .object({
    purpose: z.enum(CLEARANCE_PURPOSES),
    paymentReceipt: z.array(z.custom<MediaItem>()).max(1, "Only one receipt image is allowed"),
    eligibleForFreeCertification: z.boolean(),
    supportingDocuments: z.array(z.custom<MediaItem>()).max(5, "Only up to 5 files are allowed"),
    proofOfEligibility: z.array(z.custom<MediaItem>()).max(5, "Only up to 5 files are allowed"),
    receiveVia: z.enum(CLEARANCE_DELIVERY_METHODS),
    preferredClaimAt: z.string(),
  })
  .superRefine((data, ctx) => {
    const feeIsWaived = isClearanceFeeWaived(
      data.purpose,
      data.eligibleForFreeCertification
    );

    if (
      !feeIsWaived &&
      data.receiveVia === ONLINE_SOFT_COPY_DELIVERY_METHOD &&
      data.paymentReceipt.length === 0
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Upload your GCash payment receipt",
        path: ["paymentReceipt"],
      });
    }

    if (data.eligibleForFreeCertification && !isPaidClearancePurpose(data.purpose)) {
      ctx.addIssue({
        code: "custom",
        message: "Free certification eligibility is only available for paid clearance purposes",
        path: ["eligibleForFreeCertification"],
      });
    }

    if (isBusinessClearancePurpose(data.purpose) && data.supportingDocuments.length < 1) {
      ctx.addIssue({
        code: "custom",
        message: "Upload at least one supporting document",
        path: ["supportingDocuments"],
      });
    }

    if (data.eligibleForFreeCertification && data.proofOfEligibility.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "Upload proof of your eligibility",
        path: ["proofOfEligibility"],
      });
    }
  })
  .superRefine(checkPreferredClaimAt);

export type ClearanceDocumentRequestFormValues = z.infer<
  typeof clearanceDocumentRequestFormSchema
>;

export function normalizeClearanceRequestValues(
  data: ClearanceDocumentRequestFormValues
): ClearanceDocumentRequestFormValues {
  const eligibleForFreeCertification =
    isPaidClearancePurpose(data.purpose) && data.eligibleForFreeCertification;

  return {
    ...data,
    paymentReceipt:
      isFreeClearancePurpose(data.purpose) || eligibleForFreeCertification
        ? []
        : data.paymentReceipt,
    eligibleForFreeCertification,
    proofOfEligibility: eligibleForFreeCertification ? data.proofOfEligibility : [],
  };
}
