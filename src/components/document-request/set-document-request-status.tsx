"use client";

import type { ReactNode } from "react";
import DocumentRequestPickupForm from "@/components/document-request/forms/document-request-pickup-form";
import DocumentRequestRejectionForm from "@/components/document-request/forms/document-request-rejection-form";
import SetStatusTab, { StatusConfirmation, type SetStatusProps } from "@/components/set-status-tab";
import type { DocumentRequest } from "@/db/schema";
import { useSetDocumentRequestStatus } from "@/hooks/use-set-document-request-status";
import { defaultPickupMessage, ONLINE_SOFT_COPY_DELIVERY_METHOD } from "@/lib/pages/document-requests";

// For a Pending or Processing request.
export default function SetDocumentRequestStatus({
  request,
  onSaved,
  ...skipProps
}: SetStatusProps & { request: DocumentRequest }) {
  const { saveStatus, isSaving } = useSetDocumentRequestStatus(request, onSaved);

  const options = [
    {
      status: "Ready for Pickup",
      content: (skipButton: ReactNode) => (
        <DocumentRequestPickupForm
          isSoftCopy={request.receiveVia === ONLINE_SOFT_COPY_DELIVERY_METHOD}
          defaultValues={{ message: defaultPickupMessage(request) }}
          onSubmit={(data) => saveStatus({ status: "Ready for Pickup", ...data })}
          secondaryButton={skipButton}
        />
      ),
    },
    {
      status: "Processing",
      content: (skipButton: ReactNode) => (
        <StatusConfirmation
          description="For a document that is still being prepared. It stays in the requests to review, so you can set it to Ready for Pickup when it's done."
          submitLabel="Mark as Processing"
          onSubmit={() => saveStatus({ status: "Processing" })}
          isSaving={isSaving}
          secondaryButton={skipButton}
        />
      ),
    },
    {
      status: "Rejected",
      content: (skipButton: ReactNode) => (
        <DocumentRequestRejectionForm
          onSubmit={({ reason, attachments }) => saveStatus({ status: "Rejected", message: reason, attachments })}
          secondaryButton={skipButton}
        />
      ),
    },
  ];

  return (
    <SetStatusTab
      label="Set this request to"
      options={options.filter(({ status }) => status !== request.status)}
      isSaving={isSaving}
      {...skipProps}
    />
  );
}
