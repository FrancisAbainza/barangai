// Server-only — never import in Client Components.
import type { UploadPrefix } from "@/lib/storage";
import { censorFields } from "@/lib/profanity";
import { assertOwnUploads } from "@/lib/submission-files";
import { excessRefundFormSchema, type ExcessRefund, type ExcessRefundFormValues } from "@/schemas/excess-refund-schema";

// Checks what an admin entered, and gives the value to save. `seenRefundedAt` is from the refund the
// admin was looking at, if any, so that two admins can't both record one without noticing.
export function parseExcessRefund(
  input: ExcessRefundFormValues,
  {
    saved,
    seenRefundedAt,
    prefix,
    adminId,
  }: { saved: ExcessRefund | null; seenRefundedAt: string | null; prefix: UploadPrefix; adminId: string }
): { error: string } | { excessRefund: ExcessRefund } {
  if ((saved?.refundedAt ?? null) !== seenRefundedAt) {
    return { error: "Another admin already recorded an excess refund here. Check it before recording yours." };
  }

  const parsed = excessRefundFormSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { amount, receipt, note } = censorFields(parsed.data, ["note"]);
  assertOwnUploads(receipt, prefix, adminId, saved?.receipt);

  return {
    excessRefund: {
      amount,
      receipt,
      note: note || null,
      // A correction keeps the date of the refund.
      refundedAt: saved?.refundedAt ?? new Date().toISOString(),
    },
  };
}
