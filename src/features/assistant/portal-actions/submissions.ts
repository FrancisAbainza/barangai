// Server-only. Finds a submission by its reference number, for the actions and tools that work on one.
import { getBusinessById, type BusinessWithOwner } from "@/actions/business";
import { getComplaintById, type ComplaintWithComplainant } from "@/actions/complaints";
import { getCourtReservationById, type CourtReservationWithRequester } from "@/actions/court-reservations";
import { getDocumentRequestById, type DocumentRequestWithRequester } from "@/actions/document-requests";
import {
  businessStatusEnum,
  complaintStatusEnum,
  courtReservationStatusEnum,
  documentRequestStatusEnum,
} from "@/db/schema";
import {
  formatBusiness,
  formatComplaint,
  formatCourtReservation,
  formatDocumentRequest,
} from "@/features/assistant/tools/shared/submissions";
import { canChangeStatus } from "@/lib/pages/court-reservations";
import { ONLINE_SOFT_COPY_DELIVERY_METHOD, PICKUP_DELIVERY_METHOD } from "@/lib/pages/document-requests";

export type Submission =
  | { kind: "document-request"; record: DocumentRequestWithRequester }
  | { kind: "complaint"; record: ComplaintWithComplainant }
  | { kind: "court-reservation"; record: CourtReservationWithRequester }
  | { kind: "business"; record: BusinessWithOwner };

export const REFERENCE_NUMBER_DESCRIPTION =
  'The reference number, e.g. "DR-12" (document request), "CP-3" (complaint), "CR-7" (court reservation) or "CH-5" (business).';

// The getters check who is asking: residents get only their own submissions and the complaints they follow.
export async function getSubmission(referenceNumber: string): Promise<Submission | null> {
  const match = referenceNumber.trim().match(/^(DR|CP|CR|CH)-?(\d{1,9})$/i);
  if (!match) return null;
  const id = Number(match[2]);

  switch (match[1].toUpperCase()) {
    case "DR": {
      const record = await getDocumentRequestById(id);
      return record && { kind: "document-request", record };
    }
    case "CP": {
      const record = await getComplaintById(id);
      return record && { kind: "complaint", record };
    }
    case "CR": {
      const record = await getCourtReservationById(id);
      return record && { kind: "court-reservation", record };
    }
    default: {
      const record = await getBusinessById(id);
      return record && { kind: "business", record };
    }
  }
}

export function submissionNotFound(referenceNumber: string) {
  return { error: `There's no submission ${referenceNumber} that the user can open. Check the reference number.` };
}

export function formatSubmission({ kind, record }: Submission) {
  switch (kind) {
    case "document-request":
      return formatDocumentRequest(record);
    case "complaint":
      return formatComplaint(record);
    case "court-reservation":
      return formatCourtReservation(record);
    case "business":
      return formatBusiness(record);
  }
}

// Who submitted it. Blank for a complaint the user only follows.
export function getSubmitterName({ kind, record }: Submission) {
  switch (kind) {
    case "complaint":
      return record.complainantName;
    case "business":
      return record.ownerName;
    default:
      return record.requesterName;
  }
}

// The statuses an admin can set it to from the chat, following the pages' actions menus. Those that
// need a file are left out, since the card can't take one: a refund's receipt and a soft copy.
export function getSettableStatuses({ kind, record }: Submission): string[] {
  switch (kind) {
    case "document-request":
      return documentRequestStatusEnum.enumValues.filter((status) => {
        if (status === record.status || status === "Expired") return false;
        if (status === "Claimed") {
          return record.receiveVia === PICKUP_DELIVERY_METHOD && record.status === "Ready for Pickup";
        }
        return status !== "Ready for Pickup" || record.receiveVia !== ONLINE_SOFT_COPY_DELIVERY_METHOD;
      });
    case "complaint":
      return complaintStatusEnum.enumValues.filter((status) => status !== record.status);
    case "court-reservation":
      return courtReservationStatusEnum.enumValues.filter(
        (status) => status !== "Refunded" && canChangeStatus(record, status),
      );
    case "business":
      return businessStatusEnum.enumValues.filter((status) => status !== record.status);
  }
}
