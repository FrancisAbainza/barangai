import z from "zod";
import type { MediaItem } from "@/components/file-uploader";

export const NO_OBJECTION_REQUEST_PURPOSES = [
  "Business Permit Application",
  "Construction or Renovation",
  "Tricycle / Vehicle Operation",
  "Special Event or Gathering",
  "Use of Public Space or Road",
  "Other",
] as const;

export const NO_OBJECTION_DELIVERY_METHODS = [
  "Pickup at Barangay Hall",
  "Online Soft Copy",
] as const;

export const noObjectionDocumentRequestFormSchema = z
  .object({
    purpose: z.enum(NO_OBJECTION_REQUEST_PURPOSES),
    otherPurpose: z.string().max(255, "Purpose must be 255 characters or less").optional(),
    supportingDocuments: z.array(z.custom<MediaItem>()).max(5, "Only up to 5 files are allowed"),
    receiveVia: z.enum(NO_OBJECTION_DELIVERY_METHODS),
  })
  .refine((data) => data.purpose !== "Other" || !!data.otherPurpose?.trim(), {
    message: "Please specify your purpose",
    path: ["otherPurpose"],
  });

export type NoObjectionDocumentRequestFormValues = z.infer<
  typeof noObjectionDocumentRequestFormSchema
>;
