import z from "zod";
import { PORTAL_NAVIGATION_TARGETS, type PortalNavigationTargetId } from "@/features/assistant/portal-navigation";
import { parseDateValue, toDateValue } from "@/lib/utils";
import {
  ADDITIONAL_TRANSACTION_PURPOSES,
  ADDITIONAL_TRANSACTIONS_DELIVERY_METHODS,
} from "@/schemas/additional-transactions-document-request-schema";
import { AYUDA_RECIPIENTS } from "@/schemas/ayuda-schema";
import { BUSINESS_CATEGORIES } from "@/schemas/business-schema";
import { CLEARANCE_DELIVERY_METHODS, CLEARANCE_PURPOSES } from "@/schemas/clearance-document-request-schema";
import { INDIGENCY_DELIVERY_METHODS, INDIGENCY_REQUEST_PURPOSES } from "@/schemas/indigency-document-request-schema";
import {
  MEDICAL_ASSISTANCE_DELIVERY_METHODS,
  MEDICAL_ASSISTANCE_REQUEST_PURPOSES,
} from "@/schemas/medical-assistance-document-request-schema";
import { newsFormSchema } from "@/schemas/news-schema";
import {
  NO_OBJECTION_DELIVERY_METHODS,
  NO_OBJECTION_REQUEST_PURPOSES,
} from "@/schemas/no-objection-document-request-schema";
import { RESIDENCY_DELIVERY_METHODS, RESIDENCY_REQUEST_PURPOSES } from "@/schemas/residency-document-request-schema";
import {
  SOLO_PARENT_DELIVERY_METHODS,
  SOLO_PARENT_REQUEST_PURPOSES,
} from "@/schemas/solo-parent-document-request-schema";
import { TRANSPARENCY_CATEGORIES } from "@/schemas/transparency-schema";

// Written by the assistant, like a complaint's subject and description below. The user reviews it on the form or the confirmation card.
export const SITUATION_DRAFT_DESCRIPTION =
  "the user's situation, which you draft for them whenever they said what the document is for, even in a word or two: " +
  "one or two polite first-person sentences saying what they need it for and every related detail they gave. Write it in " +
  'the language of their own message: "para sa DOST scholarship" gives "Kailangan ko po ang sertipikong ito para sa aking ' +
  'aplikasyon sa DOST Scholarship.", and "I need it for my DOST scholarship" gives "I need this certificate for my DOST ' +
  'Scholarship application." Never add a fact they didn\'t say, such as their income, job, school, illness or family, even if the ' +
  "document implies it";

// Form dialogs the AI assistant can link to. Shared between the getFormLink tool
// (tools/shared/get-form-link.ts, for its input schema, description and links) and the components hosting
// each dialog, whose open state lives in the URL (`?dialog=<id>`, via useDialogParam in
// src/hooks/use-dialog-param.ts).
//
// Only "create" forms belong here: dialogs that act on an existing record (edit,
// delete, reject...) need a specific row and can't be opened from the chat.
//
// `page` is the portal page the dialog lives on. `audience` is who that page renders
// the dialog for — e.g. document request forms only exist in the resident view — so it
// decides which role's getFormLink lists the form.
// `prefill` lists the form fields the assistant can fill in from what the user said
// (`?prefill=`, read with useDialogPrefill). Free text is a plain string so a value too
// short for the form still gets filled in and the form's own validation flags it.
export const PORTAL_DIALOG_TARGETS = {
  "report-complaint": {
    label: "File a Complaint",
    page: "complaint",
    description: "Report a non-emergency community concern or incident to the barangay.",
    audience: "resident",
    prefill: z.object({
      // Without "always", it often sent neither for "gusto ko ireklamo yung sirang kalsada samin".
      subject: z
        .string()
        .describe('the problem in a few words, always sent once they named one, e.g. "Sirang kalsada" or "Broken streetlight"'),
      description: z
        .string()
        .describe(
          "always sent once they named a problem, even in a word or two: one to three polite first-person sentences in the " +
            'language of their message, with every detail they gave, e.g. "Nais ko pong i-report ang sirang kalsada sa aming ' +
            'lugar." Never add a detail, effect or feeling they didn\'t say, or a [placeholder]',
        ),
    }),
  },
  "court-reservation": {
    label: "Reserve the Court",
    page: "court-reservation",
    description: "Book the barangay court for a date and time.",
    audience: "all",
    prefill: z.object({
      date: z
        .string()
        // A real date from today on: the date picker can't pick a past day, but a link opened
        // later (or a date from the model's training years) would fill one in.
        .refine((value) => toDateValue(parseDateValue(value)) === value && value >= toDateValue(new Date()))
        // Without "don't assume today", the model filled in today for "pa-reserve ako 3 to 5 PM". After
        // calculateCourtFee ("magkano ang 8 to 11 AM? gusto ko mag-reserve"), it usually still does.
        .describe('"YYYY-MM-DD", only when the user said which day, e.g. "bukas" or "sa Sabado"; don\'t assume today'),
      // The model made up "Event" or "Court Reservation" without this.
      purpose: z.string().describe("only when the user said what it's for, e.g. basketball practice"),
      startTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .describe('24-hour "HH:MM"'),
      durationHours: z.coerce.number().int().min(1).describe("whole hours"),
    }),
  },
  "clearance-request": {
    label: "Request Barangay Clearance",
    page: "document-request",
    description: "General clearance for employment, business, or legal transactions.",
    audience: "resident",
    prefill: z.object({
      purpose: z.enum(CLEARANCE_PURPOSES),
      receiveVia: z.enum(CLEARANCE_DELIVERY_METHODS),
    }),
  },
  "residency-request": {
    label: "Request Certificate of Residency",
    page: "document-request",
    description: "Confirms that the resident currently lives within the barangay.",
    audience: "resident",
    prefill: z.object({
      purpose: z.enum(RESIDENCY_REQUEST_PURPOSES),
      otherPurpose: z.string().describe('only when purpose is "Other"'),
      receiveVia: z.enum(RESIDENCY_DELIVERY_METHODS),
    }),
  },
  "no-objection-request": {
    label: "Request Certificate of No Objection",
    page: "document-request",
    description: "States that the barangay has no objection to a specific request or activity.",
    audience: "resident",
    prefill: z.object({
      purpose: z.enum(NO_OBJECTION_REQUEST_PURPOSES),
      otherPurpose: z.string().describe('only when purpose is "Other"'),
      receiveVia: z.enum(NO_OBJECTION_DELIVERY_METHODS),
    }),
  },
  "indigency-request": {
    label: "Request Certificate of Indigency",
    page: "document-request",
    description: "Proof of low-income status for financial, medical, or scholarship assistance.",
    audience: "resident",
    prefill: z.object({
      purpose: z.enum(INDIGENCY_REQUEST_PURPOSES),
      otherPurpose: z.string().describe('only when purpose is "Other"'),
      situationDescription: z.string().describe(SITUATION_DRAFT_DESCRIPTION),
      receiveVia: z.enum(INDIGENCY_DELIVERY_METHODS),
    }),
  },
  "solo-parent-request": {
    label: "Request Solo Parent Certification",
    page: "document-request",
    description: "Certifies solo parent status for benefits under the Solo Parents' Welfare Act.",
    audience: "resident",
    prefill: z.object({
      purpose: z.enum(SOLO_PARENT_REQUEST_PURPOSES),
      otherPurpose: z.string().describe('only when purpose is "Other"'),
      situationDescription: z.string().describe(SITUATION_DRAFT_DESCRIPTION),
      receiveVia: z.enum(SOLO_PARENT_DELIVERY_METHODS),
    }),
  },
  "medical-assistance-request": {
    label: "Request Medical / Lab Assistance",
    page: "document-request",
    description: "Request medical or laboratory financial assistance.",
    audience: "resident",
    prefill: z.object({
      purpose: z.enum(MEDICAL_ASSISTANCE_REQUEST_PURPOSES),
      otherPurpose: z.string().describe('only when purpose is "Other"'),
      situationDescription: z.string().describe(SITUATION_DRAFT_DESCRIPTION),
      receiveVia: z.enum(MEDICAL_ASSISTANCE_DELIVERY_METHODS),
    }),
  },
  "additional-transactions-request": {
    label: "Request Additional Transactions",
    page: "document-request",
    description: "Request a Tel Net Tower or Fiber Optic Cable transaction.",
    audience: "resident",
    prefill: z.object({
      purpose: z.enum(ADDITIONAL_TRANSACTION_PURPOSES),
      receiveVia: z.enum(ADDITIONAL_TRANSACTIONS_DELIVERY_METHODS),
    }),
  },
  "submit-business": {
    label: "Submit a Business",
    page: "community-hub",
    description: "Submit a local business to the community hub directory for approval.",
    audience: "resident",
    prefill: z.object({
      name: z.string(),
      description: z.string(),
      category: z.enum(BUSINESS_CATEGORIES),
      contactNumber: z.string(),
      socialMediaLink: z.string(),
    }),
  },
  "encode-walk-in-request": {
    label: "Encode a Walk-in Document Request",
    page: "document-request",
    description: "Submit a document request for a resident who came to the barangay hall in person, chosen from the RBIM.",
    audience: "admin",
    // The resident has to be chosen first.
    prefill: z.object({}),
  },
  "encode-walk-in-complaint": {
    label: "Encode a Walk-in Complaint",
    page: "complaint",
    description: "File a complaint for a resident who came to the barangay hall in person, chosen from the RBIM.",
    audience: "admin",
    // The resident has to be chosen first.
    prefill: z.object({}),
  },
  "encode-walk-in-reservation": {
    label: "Encode a Walk-in Court Reservation",
    page: "court-reservation",
    description: "Reserve the court for a resident who came to the barangay hall in person, chosen from the RBIM.",
    audience: "admin",
    // The resident has to be chosen first.
    prefill: z.object({}),
  },
  "encode-walk-in-business": {
    label: "Encode a Walk-in Business",
    page: "community-hub",
    description: "Add a business for a resident who came to the barangay hall in person, chosen from the RBIM.",
    audience: "admin",
    // The resident has to be chosen first.
    prefill: z.object({}),
  },
  "create-ayuda-program": {
    label: "Create an Ayuda Program",
    page: "ayuda-distribution",
    description: "Start a draft ayuda (assistance) distribution program.",
    audience: "admin",
    prefill: z.object({
      name: z.string(),
      assistance: z.string().describe('what each beneficiary receives, e.g. "5 kg of rice"'),
      givenTo: z.enum(AYUDA_RECIPIENTS).describe('who gets one, e.g. "per household" is Household'),
      description: z.string(),
      venue: z.string(),
    }),
  },
  "create-news": {
    label: "Create a News Post",
    page: "news",
    description: "Publish a news post or announcement.",
    audience: "admin",
    prefill: z.object({
      title: z.string(),
      category: newsFormSchema.shape.category,
      content: z.string(),
    }),
  },
  "create-transparency-project": {
    label: "Add a Transparency Project",
    page: "transparency",
    description: "Add a barangay project to the transparency board.",
    audience: "admin",
    prefill: z.object({
      title: z.string(),
      category: z.enum(TRANSPARENCY_CATEGORIES),
      description: z.string(),
      budget: z.coerce.number().nonnegative().describe("in pesos"),
    }),
  },
  "add-barangay-official": {
    label: "Add a Barangay Official",
    page: "barangay-settings",
    description: "Add an official to the Barangay Officials list.",
    audience: "admin",
    prefill: z.object({
      name: z.string(),
      position: z.string(),
    }),
  },
  "add-sk-official": {
    label: "Add an SK Official",
    page: "barangay-settings",
    description: "Add an official to the Sangguniang Kabataan list.",
    audience: "admin",
    prefill: z.object({
      name: z.string(),
      position: z.string(),
    }),
  },
} as const satisfies Record<
  string,
  {
    label: string;
    page: PortalNavigationTargetId;
    description: string;
    audience: "resident" | "admin" | "all";
    prefill: z.ZodObject;
  }
>;

export type PortalDialogTargetId = keyof typeof PORTAL_DIALOG_TARGETS;

export const DIALOG_SEARCH_PARAM = "dialog";
export const PREFILL_SEARCH_PARAM = "prefill";

// The dialog's page with `?dialog=<id>`, which makes the page open that dialog on arrival,
// plus `&prefill=<json>` when the assistant has values to fill in.
export function getPortalDialogHref(id: PortalDialogTargetId, prefill?: Record<string, unknown>): string {
  const { href } = PORTAL_NAVIGATION_TARGETS[PORTAL_DIALOG_TARGETS[id].page];
  const params = new URLSearchParams({ [DIALOG_SEARCH_PARAM]: id });
  if (prefill && Object.keys(prefill).length > 0) {
    params.set(PREFILL_SEARCH_PARAM, JSON.stringify(prefill));
  }
  return `${href}?${params}`;
}

// `?view=<id>` on a submission's page opens its Submission Info dialog on arrival (useViewParam in
// src/hooks/use-view-param.ts). Notifications and the assistant's submission buttons link to it.
export const VIEW_SEARCH_PARAM = "view";

export function getSubmissionDialogHref(page: PortalNavigationTargetId, id: number): string {
  return `${PORTAL_NAVIGATION_TARGETS[page].href}?${VIEW_SEARCH_PARAM}=${id}`;
}

// The `?prefill=` JSON as form values, keeping only the fields the dialog's `prefill`
// schema accepts. Anything else (a made-up category, a broken link) is dropped.
export function parseDialogPrefill(id: PortalDialogTargetId, json: string | null): Record<string, unknown> {
  let values: Record<string, unknown> = {};
  try {
    values = JSON.parse(json ?? "{}") ?? {};
  } catch {
    return {};
  }

  const fields: Record<string, z.ZodType> = PORTAL_DIALOG_TARGETS[id].prefill.shape;
  const prefill: Record<string, unknown> = {};
  for (const [field, schema] of Object.entries(fields)) {
    const result = schema.safeParse(values[field]);
    if (result.success) prefill[field] = result.data;
  }
  return prefill;
}
