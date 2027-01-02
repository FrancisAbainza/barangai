"use client";

import { useState, type ReactNode } from "react";
import { encodeDocumentRequest, type CreateDocumentRequestInput } from "@/actions/document-requests";
import type { RbimResident } from "@/actions/walk-ins";
import type { MediaItem } from "@/components/file-uploader";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import EncodeWalkInDialog from "@/components/walk-in/encode-walk-in-dialog";
import { documentRequestTypeEnum, type DocumentRequest } from "@/db/schema";
import { useEncodeWalkIn } from "@/hooks/use-encode-walk-in";
import { PICKUP_DELIVERY_METHOD } from "@/lib/pages/document-requests";
import { DEFAULT_WALK_IN_PAYMENT, type WalkInStatus } from "@/schemas/walk-in-schema";
import AdditionalTransactionsDocumentRequestForm from "../forms/additional-transactions-document-request-form";
import ClearanceDocumentRequestForm from "../forms/clearance-document-request-form";
import IndigencyDocumentRequestForm from "../forms/indigency-document-request-form";
import MedicalAssistanceDocumentRequestForm from "../forms/medical-assistance-document-request-form";
import NoObjectionDocumentRequestForm from "../forms/no-objection-document-request-form";
import ResidencyDocumentRequestForm from "../forms/residency-document-request-form";
import SoloParentDocumentRequestForm from "../forms/solo-parent-document-request-form";

type DocumentType = DocumentRequest["documentType"];

type FormValues = Omit<
  CreateDocumentRequestInput,
  "documentType" | "paymentReceipt" | "supportingDocuments" | "proofOfEligibility"
> & {
  paymentReceipt?: MediaItem[];
  supportingDocuments?: MediaItem[];
  proofOfEligibility?: MediaItem[];
};

export default function EncodeDocumentRequestDialog() {
  const [documentType, setDocumentType] = useState<DocumentType>("Barangay Clearance");

  return (
    <EncodeWalkInDialog
      type="document-request"
      dialog="encode-walk-in-request"
      title="Encode a Document Request"
      pickerFields={
        <div className="space-y-1.5">
          <Label htmlFor="walk-in-document-type">Document Type</Label>
          <Select value={documentType} onValueChange={(value) => setDocumentType(value as DocumentType)}>
            <SelectTrigger id="walk-in-document-type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {documentRequestTypeEnum.enumValues.map((type) => (
                <SelectItem key={type} value={type}>
                  {type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      }
    >
      {(props) => (
        <>
          <p className="text-sm font-medium">{documentType}</p>
          <EncodeForm {...props} documentType={documentType} />
        </>
      )}
    </EncodeWalkInDialog>
  );
}

function EncodeForm({
  resident,
  status,
  documentType,
  onClose,
}: {
  resident: RbimResident;
  status: WalkInStatus<"document-request">;
  documentType: DocumentType;
  onClose: () => void;
}): ReactNode {
  const encode = useEncodeWalkIn({ type: "document-request", status, queryKeys: ["document-requests"], onSaved: onClose });

  const formProps = {
    isWalkIn: true,
    onSubmit: (data: FormValues) =>
      encode({
        files: [
          {
            // A receipt added before switching to another method isn't used.
            items: data.walkInPayment?.method === "GCash" ? data.paymentReceipt : [],
            prefix: "document-requests/payment-receipts",
          },
          { items: data.supportingDocuments, prefix: "document-requests/supporting-documents" },
          { items: data.proofOfEligibility, prefix: "document-requests/eligibility-proofs" },
        ],
        save: ([paymentReceipt, supportingDocuments, proofOfEligibility]) =>
          encodeDocumentRequest(resident.key, {
            ...data,
            documentType,
            paymentReceipt,
            supportingDocuments,
            proofOfEligibility,
          }, status),
      }),
    onCancel: onClose,
  };
  const defaultValues = { receiveVia: PICKUP_DELIVERY_METHOD } as const;
  const paidDefaultValues = { ...defaultValues, walkInPayment: DEFAULT_WALK_IN_PAYMENT };

  switch (documentType) {
    case "Barangay Clearance":
      return <ClearanceDocumentRequestForm {...formProps} defaultValues={paidDefaultValues} />;
    case "Additional Transactions":
      return <AdditionalTransactionsDocumentRequestForm {...formProps} defaultValues={paidDefaultValues} />;
    case "Certificate of Residency":
      return <ResidencyDocumentRequestForm {...formProps} defaultValues={defaultValues} />;
    case "Certificate of No Objection":
      return <NoObjectionDocumentRequestForm {...formProps} defaultValues={defaultValues} />;
    case "Certificate of Indigency":
      return <IndigencyDocumentRequestForm {...formProps} defaultValues={defaultValues} />;
    case "Solo Parent Certification":
      return <SoloParentDocumentRequestForm {...formProps} defaultValues={defaultValues} />;
    case "Medical / Lab Assistance":
      return <MedicalAssistanceDocumentRequestForm {...formProps} defaultValues={defaultValues} />;
  }
}
