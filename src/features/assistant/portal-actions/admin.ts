// Server-only. What the assistant can do for an admin. The server actions these call check the role,
// notify the residents and write the audit log, the same as when an admin uses the pages.
//
// Left out on purpose, so an admin does them on their page: deleting records, user accounts and
// roles, Barangay Settings, releasing ayuda (staff check the claimant's ID) and refunds.
import z from "zod";
import {
  addAyudaFromRbim,
  cancelAyudaProgram,
  completeAyudaProgram,
  createAyudaProgram as saveAyudaProgram,
  getAyudaCriteriaOptions,
  previewAyudaFromRbim,
  publishAyudaProgram,
  remindUnclaimedAyuda,
} from "@/actions/ayuda";
import { setBusinessStatus } from "@/actions/business";
import { setComplaintStatus } from "@/actions/complaints";
import { createCourtReservation, getTakenTimeRanges, setCourtReservationStatus } from "@/actions/court-reservations";
import { setDocumentRequestStatus } from "@/actions/document-requests";
import { createNews } from "@/actions/news";
import type { Business, Complaint, CourtReservation, DocumentRequest } from "@/db/schema";
import { PORTAL_NAVIGATION_TARGETS } from "@/features/assistant/portal-navigation";
import { formatAges, toAgeCriteria } from "@/features/assistant/portal-actions/ages";
import { defineAction } from "@/features/assistant/portal-actions/define";
import {
  formatSubmission,
  getSettableStatuses,
  getSubmission,
  getSubmitterName,
  REFERENCE_NUMBER_DESCRIPTION,
  submissionNotFound,
  type Submission,
} from "@/features/assistant/portal-actions/submissions";
import { findAyudaProgram, PROGRAM_DESCRIPTION } from "@/features/assistant/portal-actions/ayuda-programs";
import { markdownLink } from "@/features/assistant/tools/shared/links";
import { normalizeName } from "@/lib/normalization";
import {
  formatDay,
  formatRecipientCount,
  formatSchedule,
  getScheduleError,
  INCOME_OPTIONS,
  isOpenProgram,
} from "@/lib/pages/ayuda";
import {
  defaultApprovalMessage,
  formatReservationDate,
  formatReservationTime,
  getReservationRange,
  parseTimeInput,
  rangesOverlap,
} from "@/lib/pages/court-reservations";
import { defaultPickupMessage, ONLINE_SOFT_COPY_DELIVERY_METHOD } from "@/lib/pages/document-requests";
import { getPhilippineTime } from "@/lib/utils";
import { AYUDA_RECIPIENTS, ayudaProgramFormSchema, ayudaReasonSchema } from "@/schemas/ayuda-schema";
import { getCourtReservationFormSchema } from "@/schemas/court-reservation-schema";
import { newsFormSchema } from "@/schemas/news-schema";

/* -------------------------------------------------------------- Submissions */

const STATUSES = [
  "Pending",
  "Processing",
  "Ready for Pickup",
  "Claimed",
  "In Progress",
  "Resolved",
  "Dismissed",
  "Approved",
  "Verified",
  "Rejected",
] as const;

// The statuses that tell the resident something, with what the card calls it.
const MESSAGE_LABELS: Partial<Record<(typeof STATUSES)[number], string>> = {
  "Ready for Pickup": "Message to the resident",
  Approved: "Message to the resident",
  Resolved: "Message to the resident",
  Rejected: "Reason the resident will see",
  Dismissed: "Reason the resident will see",
};

// The rows that tell the admin which submission this is.
function describeSubmission({ kind, record }: Submission) {
  switch (kind) {
    case "document-request":
      return [
        { label: "Document", value: record.documentType },
        { label: "Purpose", value: record.otherPurpose || record.purpose },
        { label: "Receive via", value: record.receiveVia },
      ];
    case "complaint":
      return [
        { label: "Subject", value: record.subject },
        { label: "Priority", value: record.priority },
      ];
    case "court-reservation":
      return [
        { label: "Schedule", value: `${formatReservationDate(record.date)}, ${formatReservationTime(record)}` },
        { label: "Purpose", value: record.purpose },
      ];
    case "business":
      return [{ label: "Business", value: record.name }];
  }
}

// What to check on the payment before approving. Undefined when there's nothing to warn about.
function getPaymentWarning({ kind, record }: Submission, status: string) {
  if (status === "Rejected" || status === "Pending") return undefined;
  if (kind !== "document-request" && kind !== "court-reservation") return undefined;
  const receipt = kind === "document-request" ? record.paymentReceipt : record.gcashPayment;
  if (receipt.length === 0) return undefined;
  if (record.receiptIssues === null) return "The AI didn't check this payment receipt. Open the submission to check it first.";
  return record.receiptIssues.length > 0
    ? `Check the payment receipt first: ${record.receiptIssues.join(" ")}`
    : undefined;
}

// The same starting message as the page's form, for the statuses that have one.
function getDefaultMessage({ kind, record }: Submission, status: string) {
  if (kind === "document-request" && status === "Ready for Pickup") return defaultPickupMessage(record);
  if (kind === "court-reservation" && status === "Approved") return defaultApprovalMessage(record);
  return "";
}

// A claimed document set back to Ready for Pickup keeps the message and files it already has.
function keepsPickupDetails({ kind, record }: Submission, status: string) {
  return kind === "document-request" && record.status === "Claimed" && status === "Ready for Pickup";
}

function saveStatus({ kind, record }: Submission, status: string, message: string | undefined, seenUpdatedAt?: Date) {
  const details = message ? { message } : undefined;
  switch (kind) {
    case "document-request":
      return setDocumentRequestStatus(record.id, status as DocumentRequest["status"], details, seenUpdatedAt);
    case "complaint":
      return setComplaintStatus(record.id, status as Complaint["status"], details, seenUpdatedAt);
    case "court-reservation":
      return setCourtReservationStatus(record.id, status as CourtReservation["status"], details, seenUpdatedAt);
    case "business":
      return setBusinessStatus(
        record.id,
        status as Business["status"],
        message ? { reason: message } : undefined,
        seenUpdatedAt,
      );
  }
}

// The attachments of the old status, which the new one doesn't keep (see the useSet*Status hooks).
function getReplacedFiles(submission: Submission, status: string): { key?: string }[] {
  const { kind, record } = submission;
  switch (kind) {
    case "document-request":
      return [
        ...(status === "Claimed" || keepsPickupDetails(submission, status) ? [] : record.pickupAttachments),
        ...record.rejectionAttachments,
      ];
    case "complaint":
      return [...record.resolutionAttachments, ...record.dismissalAttachments];
    case "court-reservation":
      return [...record.approvalAttachments, ...record.rejectionAttachments, ...record.refundReceipt];
    case "business":
      return record.rejectionAttachments;
  }
}

const setSubmissionStatus = defineAction({
  description:
    "Change the status of a resident's submission: approve, verify, reject, resolve, dismiss, process or mark it as ready or " +
    "claimed. The resident is notified. One submission at a time: for several, call it again after each one is confirmed. " +
    "If the user gave no reference number, find it with findSubmissions first, and if several fit, ask which. " +
    "Document requests can be Pending, Processing, Ready for Pickup, Claimed or Rejected; complaints Pending, In Progress, " +
    "Resolved or Dismissed; court reservations Pending, Approved or Rejected; businesses Pending, Processing, Verified or Rejected. " +
    "Refunds and soft copies need a file, so link the submission for those instead.",
  inputSchema: z.object({
    referenceNumber: z.string().describe(REFERENCE_NUMBER_DESCRIPTION),
    status: z.enum(STATUSES),
    message: z
      .string()
      .optional()
      .describe(
        "What the resident will read, for Ready for Pickup, Approved, Resolved, Rejected and Dismissed. Write it politely in the " +
          "language the user used, from the reason or result they gave. Leave it empty if they gave none: they can write " +
          "it on the card. Never make up a reason.",
      ),
  }),
  prepare: async ({ referenceNumber, status, message }) => {
    const submission = await getSubmission(referenceNumber);
    if (!submission) return submissionNotFound(referenceNumber);
    const { kind, record } = submission;
    const { referenceNumber: reference, link } = formatSubmission(submission);

    if (record.status === status) return { error: `${reference} is already ${status}.` };
    if (
      kind === "document-request" &&
      status === "Ready for Pickup" &&
      record.receiveVia === ONLINE_SOFT_COPY_DELIVERY_METHOD
    ) {
      return { error: `${reference} is an online soft copy, so its file has to be attached on its page: ${link}` };
    }
    const settable = getSettableStatuses(submission);
    if (!settable.includes(status)) {
      return {
        error: `${reference} is ${record.status}, so it can't be set to ${status} here. It can be set to: ${settable.join(", ") || "nothing"}.`,
      };
    }

    const messageLabel = keepsPickupDetails(submission, status) ? undefined : MESSAGE_LABELS[status];
    const text = message?.trim() || getDefaultMessage(submission, status);

    return {
      preview: {
        title: `Set ${reference} to ${status}?`,
        details: [
          ...describeSubmission(submission),
          { label: "Submitted by", value: getSubmitterName(submission) },
          { label: "Current status", value: record.status },
        ],
        fields: messageLabel ? [{ name: "message", label: messageLabel, value: text, multiline: true }] : [],
        warning: getPaymentWarning(submission, status),
        note: "The resident will be notified.",
        confirmLabel: `Set to ${status}`,
        destructive: status === "Rejected" || status === "Dismissed",
        updatedAt: record.updatedAt,
      },
      run: async (seenUpdatedAt) => {
        if (messageLabel && !text) return { error: `Enter the ${messageLabel.toLowerCase()}.` };
        const result = await saveStatus(submission, status, messageLabel && text, seenUpdatedAt);
        if (result?.error) return { error: result.error };
        return { message: `${reference} is now ${status}.`, unusedFiles: getReplacedFiles(submission, status) };
      },
    };
  },
});

/* ------------------------------------------------------- News and the court */

const postNews = defineAction({
  description:
    "Publish a news post, event or emergency announcement on News & Announcements, when the user asks you to post it and has " +
    "said what it's about. Write the title and content yourself from their facts. They can edit both before posting. " +
    "If a detail readers need is missing, such as the date, time or place, ask for it first. " +
    "To add photos or attachments, use getFormLink's create-news form instead.",
  inputSchema: z.object({
    title: z.string(),
    category: newsFormSchema.shape.category.describe("Emergency only for urgent danger or a service interruption."),
    content: z.string().describe("The whole post in plain text, without Markdown. Write dates in words, e.g. January 4, 2027 (Monday)."),
    pinned: z.boolean().optional().describe("true only if the user asked to pin it."),
  }),
  prepare: async ({ title, category, content, pinned = false }) => {
    const parsed = newsFormSchema.safeParse({ title: title.trim(), category, content: content.trim(), pinned });
    if (!parsed.success) return { error: parsed.error.issues[0].message };

    return {
      preview: {
        title: "Publish this post?",
        details: [
          { label: "Category", value: category },
          { label: "Pinned", value: pinned ? "Yes" : "No" },
        ],
        fields: [
          { name: "title", label: "Title", value: parsed.data.title },
          { name: "content", label: "Content", value: parsed.data.content, multiline: true },
        ],
        note: "Everyone can read it, including visitors who aren't signed in.",
        confirmLabel: "Publish",
      },
      run: async () => {
        await createNews({ ...parsed.data, media: [], attachments: [] });
        const { label, href } = PORTAL_NAVIGATION_TARGETS.news;
        return { message: `"${parsed.data.title}" was posted. ${markdownLink(label, href)}` };
      },
    };
  },
});

const reserveCourt = defineAction({
  description:
    "Reserve the court for the user as an admin, for free and approved right away, once they have given the date, start time, " +
    "number of hours and purpose. It checks the rules and the schedule itself, so checkCourtAvailability isn't needed first.",
  inputSchema: z.object({
    date: z.iso.date('Send the date as "YYYY-MM-DD".'),
    startTime: z.string().describe('24-hour "HH:MM"'),
    durationHours: z.number().int().min(1),
    purpose: z.string().describe("What it's for, from the user."),
  }),
  prepare: async (input) => {
    const parsed = getCourtReservationFormSchema(true).safeParse({ ...input, gcashPayment: [] });
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const { date, durationHours, purpose } = parsed.data;
    const reservation = { date, durationHours, purpose, startTime: parseTimeInput(parsed.data.startTime)! };

    const range = getReservationRange(reservation);
    if ((await getTakenTimeRanges(date)).some((taken) => rangesOverlap(range, taken))) {
      return { error: "The selected time overlaps an existing reservation." };
    }

    const schedule = `${formatReservationDate(date)}, ${formatReservationTime(reservation)}`;
    return {
      preview: {
        title: "Reserve the court?",
        details: [
          { label: "Schedule", value: schedule },
          { label: "Purpose", value: purpose },
        ],
        note: "Admins' reservations are free and approved right away.",
        confirmLabel: "Reserve",
      },
      run: async () => {
        const result = await createCourtReservation({ ...reservation, gcashPayment: [] });
        if (result?.error) return { error: result.error };
        return { message: `The court is reserved for ${schedule}.` };
      },
    };
  },
});

/* -------------------------------------------------------------------- Ayuda */

function programLink(id: number, name: string) {
  return markdownLink(`View ${name}`, `${PORTAL_NAVIGATION_TARGETS["ayuda-distribution"].href}/${id}`);
}

const createAyudaProgram = defineAction({
  description:
    "Create a draft ayuda (assistance) program for the user. Needs its name, what each beneficiary receives and who gets one: each " +
    "Person, Household or Family. When the user gave these three, always use this and not the form. Ask for one that's missing. The schedule, venue and deadline can come later, " +
    "but it can't be published without them. Residents don't see a draft. Its next steps are addAyudaBeneficiaries, then " +
    "updateAyudaProgramStatus to publish it: offer them.",
  inputSchema: z.object({
    name: z.string(),
    assistance: z.string().describe('What each beneficiary receives, e.g. "5 kg of rice".'),
    givenTo: z.enum(AYUDA_RECIPIENTS),
    description: z.string().optional(),
    distributionDate: z.string().optional().describe('"YYYY-MM-DD"'),
    startTime: z.string().optional().describe('24-hour "HH:MM"'),
    endTime: z.string().optional().describe('24-hour "HH:MM"'),
    venue: z.string().optional(),
    claimDeadline: z.string().optional().describe('The last day to claim, as "YYYY-MM-DD".'),
  }),
  prepare: async (input) => {
    const parsed = ayudaProgramFormSchema.safeParse({
      description: "",
      distributionDate: "",
      startTime: "",
      endTime: "",
      venue: "",
      location: null,
      claimDeadline: "",
      ...input,
    });
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const program = parsed.data;

    return {
      preview: {
        title: "Create this ayuda program?",
        details: [
          { label: "Name", value: program.name },
          { label: "Assistance", value: program.assistance },
          { label: "Given to", value: `Each ${program.givenTo.toLowerCase()}` },
          { label: "Schedule", value: formatSchedule(program) },
          { label: "Venue", value: program.venue || "Not set yet" },
          { label: "Claim deadline", value: program.claimDeadline ? formatDay(program.claimDeadline) : "Not set yet" },
          ...(program.description ? [{ label: "Description", value: program.description }] : []),
        ],
        note: "It stays a draft that only admins can see until it's published.",
        confirmLabel: "Create Draft",
      },
      run: async () => {
        const result = await saveAyudaProgram(program);
        if ("error" in result) return result;
        return {
          message: `The draft "${program.name}" was created with id ${result.id}. Its masterlist is empty. ${programLink(result.id, program.name)}`,
        };
      },
    };
  },
});

// Matches what the model sent with the RBIM's own spelling, e.g. "purok 3" with "Purok 3".
function matchOptions(values: string[], options: string[]) {
  const matched = values.map((value) => options.find((option) => normalizeName(option) === normalizeName(value)));
  return matched.every((value) => value !== undefined) ? matched : null;
}

const addAyudaBeneficiaries = defineAction({
  description:
    "Add everyone in the RBIM (the barangay's resident registry) who matches the filters to an ayuda program's masterlist. " +
    "Without filters, it adds everyone in the RBIM, so only do that when the user says so. The RBIM may be outdated, so staff still " +
    "check who qualifies. To add specific people by name, link the program instead.",
  inputSchema: z.object({
    program: z.string().describe(PROGRAM_DESCRIPTION),
    sectors: z.array(z.string()).describe('Sectors as the RBIM has them, e.g. "Senior", "PWD", "Solo Parent". Empty for all.'),
    puroks: z.array(z.string()).describe("Puroks or subdivisions as the RBIM has them. Empty for all."),
    incomes: z
      .array(z.enum(INCOME_OPTIONS))
      .describe(
        "Monthly income ranges. For a household or family, it's the combined income of its members. For a limit, give every range " +
          'within it. Add "No income recorded" only if the user wants those whose income is blank. Empty for all.'
      ),
    minAge: z.number().int().optional().describe("Only for a program given to each person."),
    maxAge: z.number().int().optional().describe("Only for a program given to each person."),
  }),
  prepare: async ({ program: nameOrId, sectors, puroks, incomes, minAge, maxAge }) => {
    const [program, options] = await Promise.all([findAyudaProgram(nameOrId), getAyudaCriteriaOptions()]);
    if ("error" in program) return program;
    const programId = program.id;
    if (!isOpenProgram(program.status)) {
      return { error: `This program is ${program.status}, so its masterlist can't change.` };
    }
    const ages = toAgeCriteria(minAge, maxAge);
    if (program.givenTo !== "Person" && (ages.minAge !== null || ages.maxAge !== null)) {
      return { error: `This program is given to each ${program.givenTo.toLowerCase()}, so it can't be filtered by age.` };
    }

    const matchedSectors = matchOptions(sectors, options.sectors);
    if (!matchedSectors) return { error: `The RBIM's sectors are: ${options.sectors.join(", ") || "none"}.` };
    const matchedPuroks = matchOptions(puroks, options.puroks);
    if (!matchedPuroks) return { error: `The RBIM's puroks and subdivisions are: ${options.puroks.join(", ") || "none"}.` };

    const criteria = {
      sectors: matchedSectors,
      puroks: matchedPuroks,
      incomes,
      ...ages,
    };
    const preview = await previewAyudaFromRbim(programId, criteria);
    if ("error" in preview) return preview;
    if (preview.toAdd === 0) {
      return {
        error:
          preview.matched > 0
            ? "Everyone who matches is already on the masterlist or was removed from it."
            : "No one in the RBIM matches these filters.",
      };
    }

    const isPublished = program.status === "Scheduled";
    return {
      preview: {
        title: `Add ${formatRecipientCount(program.givenTo, preview.toAdd)} to the masterlist?`,
        details: [
          { label: "Program", value: program.name },
          { label: "Sectors", value: criteria.sectors.join(", ") || "All" },
          { label: "Puroks", value: criteria.puroks.join(", ") || "All" },
          { label: "Monthly incomes", value: criteria.incomes.join("; ") || "All" },
          ...(program.givenTo === "Person"
            ? [{ label: "Ages", value: formatAges(ages) }]
            : []),
          { label: "Already listed", value: String(program.listed) },
        ],
        warning:
          preview.withoutNumber > 0
            ? `${preview.withoutNumber} of them have no ${program.givenTo.toLowerCase()} number in the RBIM, so each will be listed alone.`
            : undefined,
        note: isPublished
          ? "The program is published, so they get stub numbers and are notified right away."
          : "The RBIM may be outdated, so check who qualifies afterwards.",
        confirmLabel: "Add to Masterlist",
      },
      run: async () => {
        const result = await addAyudaFromRbim(programId, criteria);
        if ("error" in result) return result;
        return {
          message: `${formatRecipientCount(program.givenTo, result.added)} added to "${program.name}" (id ${programId}). ${programLink(programId, program.name)}`,
        };
      },
    };
  },
});

const updateAyudaProgramStatus = defineAction({
  description:
    "Publish, complete or cancel an ayuda program, or remind the beneficiaries who haven't claimed. publish gives a draft's " +
    "beneficiaries their stub numbers and notifies them. remind notifies those who haven't claimed of the deadline. complete ends " +
    "a scheduled program. cancel stops a scheduled one and needs a reason, which the beneficiaries see. " +
    "Releasing ayuda to a claimant is done by staff on the program's page.",
  inputSchema: z.object({
    program: z.string().describe(PROGRAM_DESCRIPTION),
    action: z.enum(["publish", "remind", "complete", "cancel"]),
    reason: z
      .string()
      .optional()
      .describe("Only for cancel: the reason from the user. Leave it empty if they gave none, and they can write it on the card."),
  }),
  prepare: async ({ program: nameOrId, action, reason = "" }) => {
    const program = await findAyudaProgram(nameOrId);
    if ("error" in program) return program;
    const programId = program.id;
    const unclaimed = program.listed - program.claimed;
    const isPastDeadline = !!program.claimDeadline && program.claimDeadline < getPhilippineTime().date;

    if (action === "publish") {
      if (program.status !== "Draft") return { error: `This program is already ${program.status}.` };
      const scheduleError = getScheduleError(program);
      if (scheduleError) return { error: `${scheduleError} It's set with Edit on the program's page: ${programLink(programId, program.name)}` };
      if (isPastDeadline) return { error: "The claim deadline has already passed. Edit the program to change it first." };
      if (program.listed === 0) return { error: "Its masterlist is empty. Add at least one beneficiary first." };
    } else if (program.status !== "Scheduled") {
      return { error: `This program is ${program.status}. Only a Scheduled one allows this.` };
    } else if (action === "remind") {
      if (isPastDeadline) return { error: "The claim deadline has passed. Edit the program to extend it first." };
      if (unclaimed === 0) return { error: "Everyone on the masterlist has claimed." };
    }

    const { title, note, confirmLabel, done, run } = {
      publish: {
        title: "Publish this program?",
        note: "Everyone listed gets a stub number, and those with a portal account are notified. It can't be deleted afterwards, only cancelled.",
        confirmLabel: "Publish",
        done: "was published",
        run: () => publishAyudaProgram(programId),
      },
      remind: {
        title: "Remind unclaimed beneficiaries?",
        note: "Only those with a portal account are notified. Text the rest.",
        confirmLabel: "Send Reminder",
        done: "reminder was sent",
        run: () => remindUnclaimedAyuda(programId),
      },
      complete: {
        title: "Complete this program?",
        note: "After this, no more ayuda can be released and the masterlist can't change.",
        confirmLabel: "Complete",
        done: "was completed",
        run: () => completeAyudaProgram(programId),
      },
      cancel: {
        title: "Cancel this program?",
        note: "Beneficiaries who haven't claimed are notified and can see the reason. This can't be undone.",
        confirmLabel: "Cancel Program",
        done: "was cancelled",
        run: () => cancelAyudaProgram(programId, reason),
      },
    }[action];

    return {
      preview: {
        title,
        details: [
          { label: "Program", value: program.name },
          { label: "Schedule", value: formatSchedule(program) },
          { label: "On the masterlist", value: formatRecipientCount(program.givenTo, program.listed) },
          ...(action === "publish" ? [] : [{ label: "Unclaimed", value: String(unclaimed) }]),
        ],
        fields: action === "cancel" ? [{ name: "reason", label: "Reason beneficiaries will see", value: reason, multiline: true }] : [],
        note,
        confirmLabel,
        destructive: action === "cancel",
      },
      run: async () => {
        if (action === "cancel") {
          const parsed = ayudaReasonSchema.safeParse({ reason });
          if (!parsed.success) return { error: parsed.error.issues[0].message };
        }
        const result = await run();
        if (result?.error) return { error: result.error };
        return { message: `"${program.name}" ${done}. ${programLink(programId, program.name)}` };
      },
    };
  },
});

export const ADMIN_ACTIONS = {
  setSubmissionStatus,
  postNews,
  reserveCourt,
  createAyudaProgram,
  addAyudaBeneficiaries,
  updateAyudaProgramStatus,
};
