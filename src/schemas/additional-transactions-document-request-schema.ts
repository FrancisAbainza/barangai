import z from "zod";
import type { MediaItem } from "@/components/file-uploader";
import { ONLINE_SOFT_COPY_DELIVERY_METHOD } from "@/lib/pages/document-requests";
import { getWalkInPaymentError, walkInPaymentSchema } from "@/schemas/walk-in-schema";

export const ADDITIONAL_TRANSACTION_PURPOSES = [
  "Tel Net Tower",
  "Fiber Optic Cable",
] as const;

export const ADDITIONAL_TRANSACTIONS_DELIVERY_METHODS = [
  "Pickup at Barangay Hall",
  "Online Soft Copy",
] as const;

export type AdditionalTransactionsPurposeFees = Record<
  (typeof ADDITIONAL_TRANSACTION_PURPOSES)[number],
  number
>;

// For a walk-in, the files are optional, since staff check the originals at the barangay hall.
export function getAdditionalTransactionsDocumentRequestFormSchema(isWalkIn: boolean) {
  return z
    .object({
      purpose: z.enum(ADDITIONAL_TRANSACTION_PURPOSES),
      paymentReceipt: z.array(z.custom<MediaItem>()).max(1, "Only one receipt image is allowed"),
      eligibleForFreeCertification: z.boolean(),
      supportingDocuments: z.array(z.custom<MediaItem>()).max(5, "Only up to 5 files are allowed"),
      proofOfEligibility: z.array(z.custom<MediaItem>()).max(5, "Only up to 5 files are allowed"),
      // Only for a walk-in.
      walkInPayment: walkInPaymentSchema.optional(),
      receiveVia: z.enum(ADDITIONAL_TRANSACTIONS_DELIVERY_METHODS),
    })
    .superRefine((data, ctx) => {
      if (
        !data.eligibleForFreeCertification &&
        data.receiveVia === ONLINE_SOFT_COPY_DELIVERY_METHOD &&
        data.paymentReceipt.length === 0
      ) {
        ctx.addIssue({
          code: "custom",
          message: "Upload your GCash payment receipt",
          path: ["paymentReceipt"],
        });
      }

      if (isWalkIn && !data.eligibleForFreeCertification) {
        const error = getWalkInPaymentError(data.walkInPayment, data.paymentReceipt.length > 0);
        if (error) {
          ctx.addIssue({
            code: "custom",
            message: error.message,
            path: [error.field === "receipt" ? "paymentReceipt" : "walkInPayment"],
          });
        }
      }

      if (!isWalkIn && data.eligibleForFreeCertification && data.proofOfEligibility.length === 0) {
        ctx.addIssue({
          code: "custom",
          message: "Upload proof of your eligibility",
          path: ["proofOfEligibility"],
        });
      }
    });
}

export const additionalTransactionsDocumentRequestFormSchema = getAdditionalTransactionsDocumentRequestFormSchema(false);

export type AdditionalTransactionsDocumentRequestFormValues = z.infer<
  typeof additionalTransactionsDocumentRequestFormSchema
>;
