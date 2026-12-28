import z from "zod";
import type { MediaItem } from "@/components/file-uploader";

export const REFUND_RECEIPT_REQUIRED_ERROR = "Upload the receipt of the refund";

export const courtReservationRefundFormSchema = z.object({
  receipt: z.array(z.custom<MediaItem>()).min(1, REFUND_RECEIPT_REQUIRED_ERROR),
  note: z.string().trim(),
});

export type CourtReservationRefundFormValues = z.infer<typeof courtReservationRefundFormSchema>;
