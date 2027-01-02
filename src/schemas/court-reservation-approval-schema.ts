import z from "zod";
import type { MediaItem } from "@/components/file-uploader";

export const courtReservationApprovalFormSchema = z.object({
  message: z.string().trim().min(1, "Enter a message for the requester"),
  attachments: z.array(z.custom<MediaItem>()),
});

export type CourtReservationApprovalFormValues = z.infer<typeof courtReservationApprovalFormSchema>;
