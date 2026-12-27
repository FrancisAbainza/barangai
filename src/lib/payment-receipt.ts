// The rules for the receipt of a payment to the barangay's GCash, shared by the forms and the server.
// Reading the receipt is in receipt-check.ts, which is server-only.
import { formatDocumentRequestFee as formatAmount } from "@/lib/pages/document-requests";

// GCash's reference numbers have 13 digits ("1001 543 610110"), but residents can also pay from other
// e-wallets and banks, whose formats differ, so this only rules out what can't be one.
// "a1b2 c3d4-e5f6" → "A1B2C3D4E5F6"
export function parsePaymentReferenceNumber(value: string | null) {
  const number = (value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 40);
  return /^(?=.*\d).{6,}$/.test(number) ? number : null;
}

// "1001543610110" → "1001 543 610110", grouped like a GCash receipt so the two are easy to compare.
export function formatPaymentReferenceNumber(value: string) {
  return value.replace(/^(\d{4})(\d{3})(\d{6})$/, "$1 $2 $3");
}

export const PAYMENT_REFERENCE_NUMBER_USED_ERROR =
  "This receipt was already used for another submission. Upload the receipt of a different payment.";

export type PaidSubmission = { type: "document-request" | "court-reservation"; id: number };

export interface ReceiptDetails {
  isReceipt: boolean;
  referenceNumber: string | null;
  amount: number | null;
  // As printed, with hidden characters as "*".
  recipientNumber: string | null;
  recipientName: string | null;
  // Whether another submission already has this reference number (see findPaymentReferenceUse).
  isUsed: boolean;
}

export interface ExpectedPayment {
  // 0 while it isn't known yet.
  amountDue: number;
  gcashNumber: string;
  gcashAccountName: string;
}

// GCash and banks hide part of the recipient's number and name, and not always the same part, so these
// two check whether what's visible fits. Null if too little is visible to tell.

// "+63 917 *** 4567" fits "0917-123-4567".
export function fitsGcashNumber(printed: string | null, gcashNumber: string): boolean | null {
  // Without the start, which can be 0 or +63.
  const number = (printed ?? "").replace(/[\s()+-]/g, "").replace(/\D+/g, "*").replace(/^(63)?0?/, "");
  const visibleDigits = number.replaceAll("*", "").length;
  // Too short to be a whole number, but with nothing marked as hidden.
  if (visibleDigits < 10 && !number.includes("*")) return null;

  const pattern = number.replaceAll("*", "\\d*");
  const fits = new RegExp(`^${pattern}$`).test(gcashNumber.replace(/\D/g, "").slice(-10));
  // The first 3 digits are only the network's, so many other numbers would fit too.
  return fits && visibleDigits < 4 ? null : fits;
}

function toPlainName(name: string) {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

// "JU*N D." fits "Juan Dela Cruz". The words can be in any order, and some can be left out.
export function fitsGcashAccountName(printed: string | null, accountName: string): boolean | null {
  const words = toPlainName(printed ?? "")
    .replace(/[^a-z\s.]+/g, "*")
    .split(/[\s.]+/)
    .filter((word) => /[a-z]/.test(word));
  if (words.length === 0) return null;

  const name = toPlainName(accountName).replace(/[^a-z]+/g, " ");
  return words.every((word) => {
    const pattern = word.replaceAll("*", "[a-z ]*");
    // A single letter is an initial.
    return new RegExp(word.length === 1 ? `\\b${pattern}` : `\\b${pattern}\\b`).test(name);
  });
}

// Why the resident has to upload another receipt, or null if this one is fine.
export function getReceiptError(receipt: ReceiptDetails, expected: ExpectedPayment) {
  const { isReceipt, referenceNumber, amount, recipientNumber, recipientName, isUsed } = receipt;
  const { amountDue, gcashNumber, gcashAccountName } = expected;

  if (!isReceipt) {
    return "This doesn't look like a payment receipt. Upload a screenshot of your receipt instead.";
  }
  if (amount === null || referenceNumber === null) {
    return "We couldn't read the amount or reference number on your receipt. Upload a clearer screenshot that shows the whole receipt.";
  }
  if (isUsed) return PAYMENT_REFERENCE_NUMBER_USED_ERROR;
  // Paying more is accepted, since the resident couldn't fix it with another screenshot.
  if (amount < amountDue) {
    return `Your receipt shows ${formatAmount(amount)}, but the amount due is ${formatAmount(amountDue)}. Upload a receipt for the full amount.`;
  }
  // One of them has to fit. If the other doesn't, it may only be misread, so findReceiptIssues leaves
  // it to the admins.
  const numberFits = fitsGcashNumber(recipientNumber, gcashNumber);
  const nameFits = fitsGcashAccountName(recipientName, gcashAccountName);
  if (numberFits === null && nameFits === null) {
    return "Your receipt doesn't show who the money was sent to. Upload a screenshot of the whole receipt, including the recipient's number and name.";
  }
  if (!numberFits && !nameFits) {
    const recipient = numberFits === false ? recipientNumber : recipientName;
    return `Your receipt shows the money was sent to ${recipient}, not the barangay's GCash, ${gcashNumber} (${gcashAccountName}). Upload the receipt of your payment to the barangay.`;
  }
  return null;
}
