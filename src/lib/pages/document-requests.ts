import type { DocumentRequest } from "@/db/schema";
import { createReferenceNumbers } from "@/lib/reference-numbers";
import type { ClearancePurposeFees } from "@/schemas/clearance-document-request-schema";
import type { AdditionalTransactionsPurposeFees } from "@/schemas/additional-transactions-document-request-schema";

export const DEFAULT_CLEARANCE_PURPOSE_FEES: ClearancePurposeFees = {
  "Clearance for Local Employment": 60,
  "Bank / Loan Requirements": 80,
  "Business Clearance - Small Business": 280,
  "Business Clearance - Medium Business": 530,
  "Business Clearance - Large Business": 1030,
};

export const DEFAULT_ADDITIONAL_TRANSACTIONS_PURPOSE_FEES: AdditionalTransactionsPurposeFees = {
  "Tel Net Tower": 5030,
  "Fiber Optic Cable": 2030,
};

export function formatDocumentRequestFee(amount: number) {
  return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}`;
}

export function statusBadgeVariant(status: DocumentRequest["status"]) {
  if (status === "Pending") return "warning";
  if (status === "Processing") return "processing";
  if (status === "Ready for Pickup") return "ready";
  if (status === "Claimed") return "success";
  if (status === "Rejected") return "destructive";
  if (status === "Expired") return "expired";
  return "outline";
}

export function handlerLabel(status: DocumentRequest["status"]) {
  if (status === "Ready for Pickup" || status === "Expired") return "Prepared by";
  if (status === "Claimed") return "Released by";
  if (status === "Rejected") return "Rejected by";
  return "Being processed by";
}

// e.g. 123 → "DR-123"
export const { formatReferenceNumber, referenceNumberSearchPattern } = createReferenceNumbers("DR");

export function formatDate(date: Date | string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(date: Date | string) {
  return new Date(date).toLocaleString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// Only pickups have a preferred claim date and time.
export const PICKUP_DELIVERY_METHOD = "Pickup at Barangay Hall";
// A Barangay Clearance's GCash payment receipt is required for online soft copies and optional
// for pickups.
export const ONLINE_SOFT_COPY_DELIVERY_METHOD = "Online Soft Copy";
