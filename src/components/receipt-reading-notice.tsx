"use client";

import { CircleCheck } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import type { useReceiptReading } from "@/hooks/use-receipt-reading";
import { formatDocumentRequestFee as formatAmount } from "@/lib/pages/document-requests";
import { formatPaymentReferenceNumber } from "@/lib/payment-receipt";

interface ReceiptReadingNoticeProps {
  receipt: ReturnType<typeof useReceiptReading>;
}

// How the check of the receipt the resident just added is going. The upload field shows its error.
export default function ReceiptReadingNotice({ receipt }: ReceiptReadingNoticeProps) {
  const { reading, error, isReading, isUnreadable } = receipt;

  if (isReading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner />
        Checking your receipt...
      </p>
    );
  }
  if (isUnreadable) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        We&apos;ll check your receipt when you submit.
      </p>
    );
  }
  if (!reading || error) return null;

  return (
    <p role="status" className="flex items-start gap-2 text-sm text-muted-foreground">
      <CircleCheck className="mt-0.5 size-4 shrink-0 text-green-600 dark:text-green-500" />
      {/* Neither is null without an error. */}
      Receipt read: {formatAmount(reading.amount!)}, reference number{" "}
      {formatPaymentReferenceNumber(reading.referenceNumber!)}
    </p>
  );
}
