import z from "zod";
import type { MediaItem } from "@/components/file-uploader";

export const AYUDA_PROGRAM_STATUSES = ["Draft", "Scheduled", "Completed", "Cancelled"] as const;
export const AYUDA_BENEFICIARY_STATUSES = ["Unclaimed", "Claimed", "Removed"] as const;
// Who gets one stub: each person, or a whole household or family (see groupPeople).
export const AYUDA_RECIPIENTS = ["Person", "Household", "Family"] as const;
export const AYUDA_VERIFICATION_METHODS = ["Valid ID", "Known to barangay staff", "Other proof"] as const;

const optionalDate = z.union([z.literal(""), z.iso.date("Pick a valid date")]);
const optionalTime = z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a valid time")]);

// Optional even when publishing, since ayuda can be given house to house.
const optionalLocation = z
  .object({
    coordinates: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
    address: z.string(),
  })
  .nullable();

// The schedule can be left blank while the program is a draft (see getScheduleError).
export const ayudaProgramFormSchema = z
  .object({
    name: z.string().trim().min(3, "Name must be at least 3 characters").max(255),
    assistance: z.string().trim().min(2, "Say what each beneficiary receives").max(255),
    description: z.string().trim(),
    givenTo: z.enum(AYUDA_RECIPIENTS),
    distributionDate: optionalDate,
    startTime: optionalTime,
    endTime: optionalTime,
    venue: z.string().trim().max(255),
    location: optionalLocation,
    claimDeadline: optionalDate,
  })
  .refine(({ startTime, endTime }) => !startTime || !endTime || endTime > startTime, {
    path: ["endTime"],
    message: "The end time must be after the start time",
  })
  .refine(({ distributionDate, claimDeadline }) => !distributionDate || !claimDeadline || claimDeadline >= distributionDate, {
    path: ["claimDeadline"],
    message: "The deadline can't be before the distribution date",
  });

export type AyudaProgramFormValues = z.infer<typeof ayudaProgramFormSchema>;

const age = z.number().int().min(0).max(150).nullable();

// Which RBIM records to list. An empty filter matches everyone.
export const ayudaCriteriaSchema = z
  .object({
    sectors: z.array(z.string()),
    puroks: z.array(z.string()),
    // From INCOME_OPTIONS (src/lib/pages/ayuda.ts). Older programs saved none.
    incomes: z.array(z.string()).default([]),
    minAge: age,
    maxAge: age,
  })
  .refine(({ minAge, maxAge }) => minAge === null || maxAge === null || maxAge >= minAge, {
    path: ["maxAge"],
    message: "The oldest age can't be below the youngest",
  });

export type AyudaCriteria = z.infer<typeof ayudaCriteriaSchema>;

export const ayudaReasonSchema = z.object({
  reason: z.string().trim().min(3, "Enter a reason").max(500),
});

export const ayudaReleaseSchema = z
  .object({
    verificationMethod: z.enum(AYUDA_VERIFICATION_METHODS),
    verificationNote: z.string().trim().max(500),
    // Who is claiming: the person listed, a listed member (their index in `members`), or someone
    // else. The barangay needs papers and an approval for a representative.
    claimant: z.string().regex(/^(listed|representative|\d{1,3})$/, "Choose who is claiming"),
    representativeName: z.string().trim().max(255),
    representativeReason: z.string().trim().max(500),
    approvedBy: z.string().trim().max(255),
    authorizationDocuments: z.array(z.custom<MediaItem>()),
  })
  .superRefine((values, context) => {
    const requireField = (path: keyof typeof values, isMissing: boolean, message: string) => {
      if (isMissing) context.addIssue({ code: "custom", path: [path], message });
    };

    requireField(
      "verificationNote",
      values.verificationMethod === "Other proof" && !values.verificationNote,
      "Say what proof was shown"
    );
    if (values.claimant !== "representative") return;
    requireField("representativeName", !values.representativeName, "Enter the representative's name");
    requireField("representativeReason", !values.representativeReason, "Say why the beneficiary can't claim it");
    requireField("approvedBy", !values.approvedBy, "Enter who approved it");
    requireField(
      "authorizationDocuments",
      values.authorizationDocuments.length === 0,
      "Upload the authorization letter or other document"
    );
  });

export type AyudaReleaseValues = z.infer<typeof ayudaReleaseSchema>;
