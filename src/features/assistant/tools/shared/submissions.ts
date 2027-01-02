import type { Business, Complaint, CourtReservation, DocumentRequest } from "@/db/schema";
import { getSubmissionDialogHref } from "@/features/assistant/portal-dialogs";
import type { PortalNavigationTargetId } from "@/features/assistant/portal-navigation";
import { markdownLink } from "@/features/assistant/tools/shared/links";
import { formatReferenceNumber as formatBusinessReference } from "@/lib/pages/business";
import { formatReferenceNumber as formatComplaintReference } from "@/lib/pages/complaints";
import {
  formatReferenceNumber as formatCourtReservationReference,
  formatFee,
  formatReservationDate,
  formatReservationTime,
  isAwaitingRefund,
} from "@/lib/pages/court-reservations";
import {
  formatDocumentRequestFee,
  formatReferenceNumber as formatDocumentRequestReference,
} from "@/lib/pages/document-requests";
import { formatPhilippineDate } from "@/lib/utils";

// What the residents' getMySubmissions (resident/) and the admins' getHandledSubmissions (admin/)
// have in common: the same four kinds of submissions, shown to the model the same way. Each one's
// `link` goes to its page with `?view=<id>`, which opens its Submission Info dialog: the barangay's
// reply and attachments, and for an admin, the actions to review it. The page loads it only if
// the user may see it.

// Per kind of submission, most recent first. More than a resident usually has.
export const MAX_PER_KIND = 10;
const MAX_MESSAGE_LENGTH = 300;

// For what the reply has to say when a list is cut off: what the user has, and the page that
// lists them all.
export const LIST_DESCRIPTIONS = {
  documentRequests: { name: "document requests", page: "document-request" },
  complaints: { name: "complaints", page: "complaint" },
  followedComplaints: { name: "followed complaints", page: "complaint" },
  courtReservations: { name: "court reservations", page: "court-reservation" },
  businesses: { name: "Community Hub businesses", page: "community-hub" },
} as const satisfies Record<string, { name: string; page: PortalNavigationTargetId }>;

// e.g. "[View DR-12: Barangay Clearance request](/portal/document-request?view=12)"
export function submissionLink(label: string, page: PortalNavigationTargetId, id: number): string {
  return markdownLink(`View ${label}`, getSubmissionDialogHref(page, id));
}

function truncate(text: string | null) {
  if (!text) return undefined;
  return text.length > MAX_MESSAGE_LENGTH ? `${text.slice(0, MAX_MESSAGE_LENGTH)}…` : text;
}

// The excess of an overpayment that the barangay returned.
function formatExcessRefund({ excessRefund }: Pick<DocumentRequest, "excessRefund">) {
  return (
    excessRefund && {
      amount: formatDocumentRequestFee(excessRefund.amount),
      note: truncate(excessRefund.note),
      recorded: formatPhilippineDate(new Date(excessRefund.refundedAt)),
    }
  ) ?? undefined;
}

// What the model gets for each kind of submission.
export function formatDocumentRequest(request: DocumentRequest) {
  const referenceNumber = formatDocumentRequestReference(request.id);
  return {
    referenceNumber,
    documentType: request.documentType,
    purpose: request.purpose === "Other" ? request.otherPurpose : request.purpose,
    receiveVia: request.receiveVia,
    status: request.status,
    pickupMessage: truncate(request.pickupMessage),
    rejectionReason: truncate(request.rejectionReason),
    excessPaymentReturned: formatExcessRefund(request),
    claimedAt: request.claimedAt ? formatPhilippineDate(request.claimedAt, true) : undefined,
    submitted: formatPhilippineDate(request.createdAt),
    lastUpdated: formatPhilippineDate(request.updatedAt),
    link: submissionLink(`${referenceNumber}: ${request.documentType} request`, "document-request", request.id),
  };
}

export function formatComplaint(complaint: Complaint) {
  const referenceNumber = formatComplaintReference(complaint.id);
  return {
    referenceNumber,
    subject: complaint.subject,
    category: complaint.category,
    status: complaint.status,
    resolutionMessage: truncate(complaint.resolutionMessage),
    dismissalReason: truncate(complaint.dismissalReason),
    submitted: formatPhilippineDate(complaint.createdAt),
    lastUpdated: formatPhilippineDate(complaint.updatedAt),
    link: submissionLink(`${referenceNumber}: ${complaint.subject}`, "complaint", complaint.id),
  };
}

export function formatCourtReservation(reservation: CourtReservation) {
  const referenceNumber = formatCourtReservationReference(reservation.id);
  const date = formatReservationDate(reservation.date);
  return {
    referenceNumber,
    date,
    time: formatReservationTime(reservation),
    purpose: reservation.purpose,
    total: formatFee(Number(reservation.totalAmount)),
    status: reservation.status,
    // Expired means its date passed before the barangay reviewed it.
    waitingForRefund: isAwaitingRefund(reservation) || undefined,
    refundNote: truncate(reservation.refundNote),
    excessPaymentReturned: formatExcessRefund(reservation),
    rejectionReason: truncate(reservation.rejectionReason),
    submitted: formatPhilippineDate(reservation.createdAt),
    link: submissionLink(`${referenceNumber}: Court reservation on ${date}`, "court-reservation", reservation.id),
  };
}

export function formatBusiness(business: Business) {
  const referenceNumber = formatBusinessReference(business.id);
  return {
    referenceNumber,
    name: business.name,
    category: business.category,
    status: business.status,
    rejectionReason: truncate(business.rejectionReason),
    submitted: formatPhilippineDate(business.createdAt),
    link: submissionLink(`${referenceNumber}: ${business.name}`, "community-hub", business.id),
  };
}
