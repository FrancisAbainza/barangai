import z from "zod";
import type { MediaItem } from "@/components/file-uploader";

// The part of a GCash payment above the amount due, which the barangay sent back outside the portal.
export type ExcessRefund = {
  amount: number;
  receipt: Omit<MediaItem, "file">[];
  note: string | null;
  // ISO date and time.
  refundedAt: string;
};

export const excessRefundFormSchema = z.object({
  amount: z
    .number("Enter the amount you sent back")
    .positive("The amount must be more than 0")
    .max(100_000, "The amount must be ₱100,000 or less")
    .refine((amount) => Number(amount.toFixed(2)) === amount, "The amount can only have 2 decimal places"),
  receipt: z.array(z.custom<MediaItem>()).length(1, "Upload the receipt of the refund"),
  note: z.string().trim(),
});

export type ExcessRefundFormInput = z.input<typeof excessRefundFormSchema>;
export type ExcessRefundFormValues = z.infer<typeof excessRefundFormSchema>;
