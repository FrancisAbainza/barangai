import z from "zod";
import type { MediaItem } from "@/components/file-uploader";

export const SOFT_COPY_REQUIRED_ERROR = "Attach the soft copy of the document";

// The requester of an online soft copy only gets it through the attachments, so it needs one.
export function getDocumentRequestPickupFormSchema(isSoftCopy: boolean) {
  const attachments = z.array(z.custom<MediaItem>());

  return z.object({
    message: z.string().min(1, "Enter a message for the requester"),
    attachments: isSoftCopy ? attachments.min(1, SOFT_COPY_REQUIRED_ERROR) : attachments,
  });
}

export type DocumentRequestPickupFormValues = z.infer<
  ReturnType<typeof getDocumentRequestPickupFormSchema>
>;
