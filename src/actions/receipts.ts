"use server";

import { auth } from "@clerk/nextjs/server";
import type { PaidSubmission, ReceiptDetails } from "@/lib/payment-receipt";
import { findPaymentReferenceUse } from "@/lib/payment-reference-check";
import { readReceiptImage } from "@/lib/receipt-check";

// Lets the form tell the resident about a wrong receipt right away. The uploaded receipt is read
// again when they submit (see checkReceipt), since what the browser sends can't be trusted.
// `current` is the submission being edited, whose own receipt can be added again.
export async function readReceipt(image: Blob, current?: PaidSubmission): Promise<ReceiptDetails> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const reading = await readReceiptImage(new Uint8Array(await image.arrayBuffer()));
  const { referenceNumber } = reading;
  return {
    isReceipt: reading.isReceipt,
    referenceNumber,
    amount: reading.amount,
    recipientNumber: reading.recipientNumber,
    recipientName: reading.recipientName,
    isUsed: !!referenceNumber && !!(await findPaymentReferenceUse(referenceNumber, current)),
  };
}
