// Server-only. What the assistant can do for a resident. The server actions these call check the
// resident's profile and that the submission is theirs.
import z from "zod";
import { deleteBusiness } from "@/actions/business";
import { deleteComplaint, unfollowComplaint } from "@/actions/complaints";
import { deleteCourtReservation } from "@/actions/court-reservations";
import { createDocumentRequest, deleteDocumentRequest } from "@/actions/document-requests";
import { getUnreadNotificationCount, markAllNotificationsRead } from "@/actions/notifications";
import { getBarangaySettings } from "@/actions/settings";
import type { PortalActionPreview } from "@/features/assistant/portal-actions/catalog";
import { SITUATION_DRAFT_DESCRIPTION } from "@/features/assistant/portal-dialogs";
import { defineAction } from "@/features/assistant/portal-actions/define";
import {
  getSubmission,
  REFERENCE_NUMBER_DESCRIPTION,
  submissionNotFound,
  type Submission,
} from "@/features/assistant/portal-actions/submissions";
import { formatReferenceNumber as formatBusinessReference } from "@/lib/pages/business";
import { formatReferenceNumber as formatComplaintReference } from "@/lib/pages/complaints";
import {
  formatReferenceNumber as formatCourtReservationReference,
  formatReservationDate,
  formatReservationTime,
} from "@/lib/pages/court-reservations";
import {
  formatDocumentRequestFee,
  formatReferenceNumber as formatDocumentRequestReference,
  ONLINE_SOFT_COPY_DELIVERY_METHOD,
} from "@/lib/pages/document-requests";
import {
  CLEARANCE_PURPOSES,
  clearanceDocumentRequestFormSchema,
  isBusinessClearancePurpose,
  isPaidClearancePurpose,
} from "@/schemas/clearance-document-request-schema";
import {
  INDIGENCY_REQUEST_PURPOSES,
  indigencyDocumentRequestFormSchema,
} from "@/schemas/indigency-document-request-schema";
import {
  NO_OBJECTION_REQUEST_PURPOSES,
  noObjectionDocumentRequestFormSchema,
} from "@/schemas/no-objection-document-request-schema";
import {
  RESIDENCY_DELIVERY_METHODS,
  RESIDENCY_REQUEST_PURPOSES,
  residencyDocumentRequestFormSchema,
} from "@/schemas/residency-document-request-schema";
import {
  SOLO_PARENT_REQUEST_PURPOSES,
  soloParentDocumentRequestFormSchema,
} from "@/schemas/solo-parent-document-request-schema";

// The document types that can be requested without uploading a file. The others need one, so they're
// requested on their form: Medical / Lab Assistance, Additional Transactions and business clearances.
const DOCUMENT_TYPES = {
  "Barangay Clearance": {
    schema: clearanceDocumentRequestFormSchema,
    purposes: CLEARANCE_PURPOSES.filter((purpose) => !isBusinessClearancePurpose(purpose)),
  },
  "Certificate of Residency": { schema: residencyDocumentRequestFormSchema, purposes: RESIDENCY_REQUEST_PURPOSES },
  "Certificate of No Objection": {
    schema: noObjectionDocumentRequestFormSchema,
    purposes: NO_OBJECTION_REQUEST_PURPOSES,
  },
  "Certificate of Indigency": { schema: indigencyDocumentRequestFormSchema, purposes: INDIGENCY_REQUEST_PURPOSES },
  "Solo Parent Certification": {
    schema: soloParentDocumentRequestFormSchema,
    purposes: SOLO_PARENT_REQUEST_PURPOSES,
  },
} as const;

const PAID_PURPOSES = DOCUMENT_TYPES["Barangay Clearance"].purposes.filter(isPaidClearancePurpose);

type DocumentType = keyof typeof DOCUMENT_TYPES;
const documentTypes = Object.keys(DOCUMENT_TYPES) as [DocumentType, ...DocumentType[]];

// Becomes an Online Soft Copy. Without this option, the model picked Pickup for users who hadn't said.
const RECEIVE_VIA_NOT_SAID = "Not said";

const submitDocumentRequest = defineAction({
  description:
    "Submit a document request for the user, when they want you to request it for them and need nothing uploaded. " +
    "Every required detail has to come from the user: the document and its purpose. " +
    `If they didn't say how they want to receive it, don't ask: send "${RECEIVE_VIA_NOT_SAID}", which makes it an Online Soft Copy. ` +
    "For a Certificate of Indigency or Solo Parent Certification, draft their situation from what they said instead of " +
    "asking for it, since they can edit it on the card. If only one or two are missing, ask for " +
    "them in one message, listing the options. If you gave them the form's link and they then give the details in the chat, use this. Use getFormLink instead when they only name the document, want the form, " +
    "have a file to attach, are paying by GCash, or need a document that isn't here. " +
    "If they asked you to request it but haven't said the purpose, ask for it, even if they want an Online Soft Copy: " +
    "whether it can be requested here depends on the purpose, so don't refuse or give the form before you know it. " +
    "Free documents can be requested here for either Pickup at Barangay Hall or Online Soft Copy. Only these Barangay " +
    `Clearance purposes are paid: ${JSON.stringify(PAID_PURPOSES)}. When the purpose is one of those and the ` +
    "user didn't choose pickup, give the form's link instead, tell them it's because the GCash receipt has to be uploaded there, and " +
    "offer to request it here for pickup. The purposes:\n" +
    documentTypes.map((type) => `- ${type}: ${JSON.stringify(DOCUMENT_TYPES[type].purposes)}`).join("\n"),
  inputSchema: z.object({
    documentType: z.enum(documentTypes),
    purpose: z.string().describe("One of the document's purposes, exactly as listed."),
    otherPurpose: z.string().optional().describe('The purpose in the user\'s words, only when purpose is "Other".'),
    situationDescription: z
      .string()
      .optional()
      .describe(`Only for a Certificate of Indigency or Solo Parent Certification: ${SITUATION_DRAFT_DESCRIPTION}.`),
    receiveVia: z
      .enum([...RESIDENCY_DELIVERY_METHODS, RECEIVE_VIA_NOT_SAID])
      .describe(`What the user chose, or "${RECEIVE_VIA_NOT_SAID}" if they haven't said how they want to receive it. Never choose for them.`),
  }),
  prepare: async ({ documentType, purpose, otherPurpose, situationDescription, receiveVia: chosenReceiveVia }) => {
    const isDefaultReceiveVia = chosenReceiveVia === RECEIVE_VIA_NOT_SAID;
    const receiveVia = isDefaultReceiveVia ? ONLINE_SOFT_COPY_DELIVERY_METHOD : chosenReceiveVia;
    const { schema, purposes } = DOCUMENT_TYPES[documentType];
    if (!(purposes as readonly string[]).includes(purpose)) {
      return { error: `${documentType} can't be requested here for "${purpose}". The purposes are: ${purposes.join(", ")}.` };
    }
    const hasSituation = documentType === "Certificate of Indigency" || documentType === "Solo Parent Certification";
    // The form's own rules. A paid soft copy fails here, since it needs a receipt.
    const parsed = schema.safeParse({
      purpose,
      otherPurpose: purpose === "Other" ? otherPurpose : undefined,
      situationDescription: situationDescription ?? "",
      receiveVia,
      supportingDocuments: [],
      paymentReceipt: [],
      proofOfEligibility: [],
      eligibleForFreeCertification: false,
    });
    if (!parsed.success) {
      return { error: `${parsed.error.issues[0].message}. If it needs a file, give the user the form's link instead.` };
    }

    const { clearancePurposeFees } = await getBarangaySettings();
    const fee =
      documentType === "Barangay Clearance" ? ((clearancePurposeFees as Record<string, number>)[purpose] ?? 0) : 0;

    return {
      preview: {
        title: `Request a ${documentType}`,
        details: [
          { label: "Purpose", value: purpose === "Other" ? otherPurpose! : purpose },
          { label: "Receive via", value: receiveVia },
          { label: "Fee", value: fee > 0 ? formatDocumentRequestFee(fee) : "Free" },
        ],
        fields: hasSituation
          ? [{ name: "situationDescription", label: "Your situation", value: situationDescription ?? "", multiline: true }]
          : [],
        note:
          fee > 0
            ? "To pay by GCash or attach a file, use the form instead."
            : isDefaultReceiveVia
              ? "You'll get a soft copy since you didn't say how to receive it. To pick it up instead, tap Not Now and say so."
              : undefined,
        confirmLabel: "Submit Request",
      },
      run: async () => {
        // The parsed values, since createDocumentRequest checks the same schema, empty file lists included.
        const result = await createDocumentRequest({ documentType, ...parsed.data });
        if (result?.error) return { error: result.error };
        return { message: `The ${documentType} request was submitted and is now Pending.` };
      },
    };
  },
});

type DeletableSubmission = Pick<PortalActionPreview, "title" | "details"> & {
  referenceNumber: string;
  files: { key?: string }[];
  remove: () => Promise<void>;
};

// The files are the ones each page's delete dialog removes.
function toDeletable({ kind, record }: Submission): DeletableSubmission {
  switch (kind) {
    case "document-request":
      return {
        referenceNumber: formatDocumentRequestReference(record.id),
        title: `Delete this ${record.documentType} request?`,
        details: [
          { label: "Purpose", value: record.otherPurpose || record.purpose },
          { label: "Status", value: record.status },
        ],
        files: [
          ...record.paymentReceipt,
          ...record.supportingDocuments,
          ...record.proofOfEligibility,
          ...record.pickupAttachments,
          ...record.rejectionAttachments,
          ...(record.excessRefund?.receipt ?? []),
        ],
        remove: () => deleteDocumentRequest(record.id),
      };
    case "complaint":
      return {
        referenceNumber: formatComplaintReference(record.id),
        title: "Delete this complaint?",
        details: [
          { label: "Subject", value: record.subject },
          { label: "Status", value: record.status },
        ],
        files: [...record.evidence, ...record.resolutionAttachments, ...record.dismissalAttachments],
        remove: () => deleteComplaint(record.id),
      };
    case "court-reservation":
      return {
        referenceNumber: formatCourtReservationReference(record.id),
        title: "Delete this court reservation?",
        details: [
          { label: "Date", value: formatReservationDate(record.date) },
          { label: "Time", value: formatReservationTime(record) },
          { label: "Status", value: record.status },
        ],
        files: [
          ...record.gcashPayment,
          ...record.rejectionAttachments,
          ...record.refundReceipt,
          ...(record.excessRefund?.receipt ?? []),
        ],
        remove: () => deleteCourtReservation(record.id),
      };
    case "business":
      return {
        referenceNumber: formatBusinessReference(record.id),
        title: "Delete this business?",
        details: [
          { label: "Name", value: record.name },
          { label: "Status", value: record.status },
        ],
        files: [...record.photos, ...record.permit],
        remove: () => deleteBusiness(record.id),
      };
  }
}

const deleteSubmission = defineAction({
  description:
    "Delete one of the user's own submissions, which is how a resident cancels it. A document request, complaint or court " +
    "reservation can be deleted only while it's Pending, and a business at any time. Get the reference number from " +
    "getMySubmissions if the user didn't give it, and if several could be the one they mean, ask which.",
  inputSchema: z.object({ referenceNumber: z.string().describe(REFERENCE_NUMBER_DESCRIPTION) }),
  prepare: async ({ referenceNumber }) => {
    const submission = await getSubmission(referenceNumber);
    if (!submission) return submissionNotFound(referenceNumber);
    const { kind, record } = submission;

    if (kind === "complaint" && record.isFollowing) {
      return { error: "Another resident filed this complaint, and the user only follows it. They can stop following it instead." };
    }
    if (kind === "complaint" && record.followerCount > 0) {
      return { error: "Other residents are following this complaint, so it can't be deleted." };
    }
    if (kind !== "business" && record.encodedBy) {
      return { error: "The barangay's staff encoded this for the user, so only they can delete it." };
    }
    if (kind !== "business" && record.status !== "Pending") {
      return { error: `It's already ${record.status}. Only a Pending one can be deleted.` };
    }

    const { referenceNumber: reference, title, details, files, remove } = toDeletable(submission);
    return {
      preview: {
        title,
        details: [{ label: "Reference No.", value: reference }, ...details],
        note: "This permanently deletes it and all its files. It can't be undone.",
        confirmLabel: "Delete",
        destructive: true,
      },
      run: async () => {
        await remove();
        return { message: `${reference} was deleted.`, unusedFiles: files };
      },
    };
  },
});

const unfollowComplaintAction = defineAction({
  description:
    "Stop following another resident's complaint, which takes it out of the user's My Complaints and ends its updates. " +
    "It's only for one of the followedComplaints in getMySubmissions.",
  inputSchema: z.object({ referenceNumber: z.string().describe('The complaint\'s reference number, e.g. "CP-3".') }),
  prepare: async ({ referenceNumber }) => {
    const submission = await getSubmission(referenceNumber);
    if (submission?.kind !== "complaint" || !submission.record.isFollowing) {
      return { error: `The user isn't following a complaint ${referenceNumber}.` };
    }
    const { record } = submission;
    const reference = formatComplaintReference(record.id);

    return {
      preview: {
        title: "Stop following this complaint?",
        details: [
          { label: "Reference No.", value: reference },
          { label: "Subject", value: record.subject },
          { label: "Status", value: record.status },
        ],
        note: "It leaves your My Complaints, and you won't get its updates anymore.",
        confirmLabel: "Stop Following",
        destructive: true,
      },
      run: async () => {
        await unfollowComplaint(record.id);
        return { message: `The user no longer follows ${reference}.` };
      },
    };
  },
});

const markNotificationsRead = defineAction({
  description: "Mark all of the user's notifications as read. Only when they ask for it.",
  inputSchema: z.object({}),
  prepare: async () => {
    const unread = await getUnreadNotificationCount();
    if (unread === 0) return { error: "The user has no unread notifications." };

    return {
      preview: {
        title: "Mark all notifications as read?",
        details: [{ label: "Unread", value: String(unread) }],
        confirmLabel: "Mark All as Read",
      },
      run: async () => {
        await markAllNotificationsRead();
        return { message: "All notifications were marked as read." };
      },
    };
  },
});

export const RESIDENT_ACTIONS = {
  submitDocumentRequest,
  deleteSubmission,
  unfollowComplaint: unfollowComplaintAction,
  markNotificationsRead,
};
