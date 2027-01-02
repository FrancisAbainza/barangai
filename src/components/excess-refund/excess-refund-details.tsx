import { Undo2 } from "lucide-react";
import MediaPreviewList from "@/components/media-preview-list";
import type { MediaItem } from "@/components/file-uploader";
import { formatDateTime, formatDocumentRequestFee } from "@/lib/pages/document-requests";
import type { ExcessRefund } from "@/schemas/excess-refund-schema";

// Shown in Submission Info, to the resident too.
export default function ExcessRefundDetails({ excessRefund }: { excessRefund: ExcessRefund | null }) {
  if (!excessRefund) return null;

  return (
    <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-950/40">
      <div className="flex items-center gap-2 text-blue-800 dark:text-blue-300">
        <Undo2 className="size-4 shrink-0" />
        <p className="text-sm font-semibold">Excess Payment Refunded</p>
      </div>

      <p className="text-sm">
        The barangay returned {formatDocumentRequestFee(excessRefund.amount)}, the amount paid over the total due.
      </p>
      {excessRefund.note && <p className="text-sm">{excessRefund.note}</p>}
      <p className="text-xs text-muted-foreground">Recorded on {formatDateTime(excessRefund.refundedAt)}</p>

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Refund Receipt</p>
        <MediaPreviewList items={excessRefund.receipt as MediaItem[]} />
      </div>
    </div>
  );
}
