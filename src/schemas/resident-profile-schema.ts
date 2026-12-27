import type { MediaItem } from "@/components/file-uploader";
import z from "zod";

export const VALID_ID_TYPES = [
  "National ID",
  "TIN",
  "Pag-IBIG",
  "Police Clearance",
  "NBI Clearance",
] as const;

export type ValidIdType = (typeof VALID_ID_TYPES)[number];

// A National ID has its QR code, and details such as the sex and place of birth, on the back. Don't
// add Pag-IBIG: its Loyalty Card Plus is also a debit card, with the card number on the back.
const ID_TYPES_WITH_REQUIRED_BACK: readonly ValidIdType[] = ["National ID"];

export function requiresValidIdBack(idType: ValidIdType) {
  return ID_TYPES_WITH_REQUIRED_BACK.includes(idType);
}

// The formats that the AI check of the ID photo can read (src/lib/valid-id-check.ts).
const VALID_ID_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

function isSupportedPhoto(photo: MediaItem) {
  return !photo.contentType || VALID_ID_PHOTO_TYPES.includes(photo.contentType);
}

function checkValidIdBack(
  data: { validIdType: ValidIdType; validIdBack?: MediaItem[] },
  ctx: z.RefinementCtx,
) {
  if (requiresValidIdBack(data.validIdType) && !data.validIdBack?.length) {
    ctx.addIssue({
      code: "custom",
      path: ["validIdBack"],
      message: `Upload a photo of the back of your ${data.validIdType}`,
    });
  }
}

const residentProfileFields = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  validIdType: z.enum(VALID_ID_TYPES),
  validIdFront: z
    .array(z.custom<MediaItem>())
    .min(1, "Upload a photo of the front of your valid ID")
    .max(1, "Only one ID image is allowed")
    .refine((photos) => photos.every(isSupportedPhoto), "Upload a JPG, PNG or WebP photo"),
  validIdBack: z
    .array(z.custom<MediaItem>())
    .max(1, "Only one ID image is allowed")
    .refine((photos) => photos.every(isSupportedPhoto), "Upload a JPG, PNG or WebP photo")
    .optional(),
});

export const residentNameSchema = residentProfileFields.pick({ firstName: true, lastName: true });

export const residentProfileFormSchema = residentProfileFields.superRefine(checkValidIdBack);

export const residentIdUpdateSchema = residentProfileFields
  .pick({ validIdType: true, validIdFront: true, validIdBack: true })
  .superRefine(checkValidIdBack);

export type ResidentProfileFormValues = z.infer<typeof residentProfileFormSchema>;
export type ResidentIdUpdateFormValues = z.infer<typeof residentIdUpdateSchema>;
