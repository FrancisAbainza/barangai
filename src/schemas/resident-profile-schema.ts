import type { MediaItem } from "@/components/file-uploader";
import z from "zod";

export const VALID_ID_TYPES = [
  "National ID",
  "TIN",
  "Pag-IBIG",
  "Police Clearance",
  "NBI Clearance",
] as const;

export const residentProfileFormSchema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  validIdType: z.enum(VALID_ID_TYPES),
  validIdFront: z
    .array(z.custom<MediaItem>())
    .min(1, "Upload a photo of the front of your valid ID")
    .max(1, "Only one ID image is allowed"),
  validIdBack: z
    .array(z.custom<MediaItem>())
    .max(1, "Only one ID image is allowed")
    .optional(),
});

export const residentIdUpdateSchema = residentProfileFormSchema.pick({
  validIdType: true,
  validIdFront: true,
  validIdBack: true,
});

export type ResidentProfileFormValues = z.infer<typeof residentProfileFormSchema>;
export type ResidentIdUpdateFormValues = z.infer<typeof residentIdUpdateSchema>;
