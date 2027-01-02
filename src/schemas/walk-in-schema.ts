import z from "zod";
import { BUSINESS_STATUSES } from "@/schemas/business-schema";
import { COMPLAINT_STATUSES } from "@/schemas/complaint-schema";

// The statuses an admin can encode a walk-in with, since the barangay may have handled it already. Expired
// is only set automatically, and Refunded needs the refund's receipt.
export const WALK_IN_STATUSES = {
  "document-request": ["Pending", "Processing", "Ready for Pickup", "Claimed", "Rejected"],
  complaint: COMPLAINT_STATUSES,
  "court-reservation": ["Pending", "Approved"],
  business: BUSINESS_STATUSES,
} as const;

export type WalkInType = keyof typeof WALK_IN_STATUSES;

// `message` is the reason for Rejected or Dismissed, or how it was Resolved.
export type WalkInStatus<T extends WalkInType = WalkInType> = {
  status: (typeof WALK_IN_STATUSES)[T][number];
  message: string;
};

export const DEFAULT_WALK_IN_STATUSES: { [T in WalkInType]: WalkInStatus<T>["status"] } = {
  "document-request": "Pending",
  complaint: "Pending",
  "court-reservation": "Approved",
  business: "Verified",
};

// The statuses that need a message, and how the field asks for it.
export const WALK_IN_STATUS_MESSAGES: Partial<Record<WalkInStatus["status"], { label: string; placeholder: string }>> = {
  Rejected: { label: "Reason", placeholder: "Why was it rejected?" },
  Dismissed: { label: "Reason", placeholder: "Why was it dismissed?" },
  Resolved: { label: "Message", placeholder: "How was it resolved?" },
};

// What's wrong with the status, or null. The actions check it too, since they can be called without the form.
export function getWalkInStatusError(type: WalkInType, { status, message }: WalkInStatus): string | null {
  if (!(WALK_IN_STATUSES[type] as readonly string[]).includes(status)) return "Select a valid status.";
  const field = WALK_IN_STATUS_MESSAGES[status];
  if (field && !message.trim()) return `Enter the ${field.label.toLowerCase()} for the ${status} status.`;
  return null;
}

export const WALK_IN_PAYMENT_METHODS = ["Cash", "GCash", "Pay when claiming"] as const;

export type WalkInPaymentMethod = (typeof WALK_IN_PAYMENT_METHODS)[number];

export const OFFICIAL_RECEIPT_NUMBER_MAX_LENGTH = 40;

// How a walk-in resident paid. The fields are only in the forms of paid submissions, and only an admin
// encoding a walk-in fills them in.
export const walkInPaymentSchema = z.object({
  method: z.enum(WALK_IN_PAYMENT_METHODS),
  // Only for cash.
  officialReceiptNumber: z
    .string()
    .trim()
    .max(
      OFFICIAL_RECEIPT_NUMBER_MAX_LENGTH,
      `The official receipt number must be ${OFFICIAL_RECEIPT_NUMBER_MAX_LENGTH} characters or less`
    ),
});

export type WalkInPayment = z.infer<typeof walkInPaymentSchema>;

export const DEFAULT_WALK_IN_PAYMENT: WalkInPayment = { method: "Cash", officialReceiptNumber: "" };

// What's missing from the payment, and the field it's shown on, or null.
export function getWalkInPaymentError(
  payment: WalkInPayment | undefined,
  hasGcashReceipt: boolean
): { field: "payment" | "receipt"; message: string } | null {
  if (!payment) return { field: "payment", message: "Select how the resident paid" };
  if (payment.method === "Cash" && !payment.officialReceiptNumber.trim()) {
    return { field: "payment", message: "Enter the official receipt number" };
  }
  if (payment.method === "GCash" && !hasGcashReceipt) {
    return { field: "receipt", message: "Upload the resident's GCash payment receipt" };
  }
  return null;
}
