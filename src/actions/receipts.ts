"use server";

import { auth } from "@clerk/nextjs/server";
import type { ReceiptDetails } from "@/lib/payment-receipt";
import { readReceiptImage } from "@/lib/receipt-check";

// Lets the form tell the resident about a wrong receipt right away. The uploaded receipt is read
// again when they submit (see checkReceipt), since what the browser sends can't be trusted.
export async function readReceipt(image: Blob): Promise<ReceiptDetails> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const reading = await readReceiptImage(new Uint8Array(await image.arrayBuffer()));
  return {
    isReceipt: reading.isReceipt,
    referenceNumber: reading.referenceNumber,
    amount: reading.amount,
    recipientNumber: reading.recipientNumber,
    recipientName: reading.recipientName,
  };
}
