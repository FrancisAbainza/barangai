import z from "zod";
import type { MediaItem } from "@/components/file-uploader";

export const RESIDENCY_REQUEST_PURPOSES = [
  "Employment Requirement",
  "School Requirement",
  "Loan or Bank Transaction",
  "Government Transaction",
  "Travel Requirement",
  "Medical or Financial Assistance",
  "Other",
] as const;

export const RESIDENCY_DELIVERY_METHODS = [
  "Pickup at Barangay Hall",
  "Online Soft Copy",
] as const;

export const residencyDocumentRequestFormSchema = z
  .object({
    purpose: z.enum(RESIDENCY_REQUEST_PURPOSES),
    otherPurpose: z.string().max(255, "Purpose must be 255 characters or less").optional(),
    supportingDocuments: z.array(z.custom<MediaItem>()).max(5, "Only up to 5 files are allowed"),
    receiveVia: z.enum(RESIDENCY_DELIVERY_METHODS),
  })
  .refine((data) => data.purpose !== "Other" || !!data.otherPurpose?.trim(), {
    message: "Please specify your purpose",
    path: ["otherPurpose"],
  });

export type ResidencyDocumentRequestFormValues = z.infer<
  typeof residencyDocumentRequestFormSchema
>;
