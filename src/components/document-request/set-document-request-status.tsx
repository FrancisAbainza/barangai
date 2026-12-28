"use client";

import { useState } from "react";
import { ListChecks, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import DocumentRequestPickupForm from "@/components/document-request/forms/document-request-pickup-form";
import DocumentRequestRejectionForm from "@/components/document-request/forms/document-request-rejection-form";
import type { DocumentRequest } from "@/db/schema";
import { useSetDocumentRequestStatus } from "@/hooks/use-set-document-request-status";
import { defaultPickupMessage, ONLINE_SOFT_COPY_DELIVERY_METHOD } from "@/lib/pages/document-requests";

const STATUSES = ["Ready for Pickup", "Processing", "Rejected"] as const;

interface SetDocumentRequestStatusProps {
  request: DocumentRequest;
  onSaved: () => void;
  onSkip?: () => void;
  isSkipping?: boolean;
}

// The Set Status tab of a Pending or Processing request's Submission Info dialog.
export default function SetDocumentRequestStatus({
  request,
  onSaved,
  onSkip,
  isSkipping,
}: SetDocumentRequestStatusProps) {
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("Ready for Pickup");
  const { saveStatus, isSaving } = useSetDocumentRequestStatus(request, onSaved);

  const skipButton = onSkip && (
    <Button type="button" variant="outline" onClick={onSkip} disabled={isSaving || isSkipping}>
      {isSkipping && <Loader2 className="animate-spin" />}
      Skip for now
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <FieldSet>
        <FieldLegend variant="label">Set this request to</FieldLegend>
        <RadioGroup
          value={status}
          onValueChange={(value) => setStatus(value as (typeof STATUSES)[number])}
          disabled={isSaving}
          className="sm:flex sm:gap-6"
        >
          {STATUSES.filter((option) => option !== request.status).map((option) => (
            <Label key={option} className="font-normal">
              <RadioGroupItem value={option} />
              {option}
            </Label>
          ))}
        </RadioGroup>
      </FieldSet>

      {/* The forms stay mounted, so switching between the choices keeps what was typed. */}
      <div hidden={status !== "Ready for Pickup"}>
        <DocumentRequestPickupForm
          isSoftCopy={request.receiveVia === ONLINE_SOFT_COPY_DELIVERY_METHOD}
          defaultValues={{ message: defaultPickupMessage(request) }}
          onSubmit={(data) => saveStatus({ status: "Ready for Pickup", ...data })}
          secondaryButton={skipButton}
        />
      </div>

      <div hidden={status !== "Rejected"}>
        <DocumentRequestRejectionForm
          onSubmit={({ reason, attachments }) =>
            saveStatus({ status: "Rejected", message: reason, attachments })
          }
          secondaryButton={skipButton}
        />
      </div>

      {status === "Processing" && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            For a document that is still being prepared. It stays in the requests to review, so you can set it
            to Ready for Pickup when it&apos;s done.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {skipButton}
            <Button onClick={() => saveStatus({ status: "Processing" })} disabled={isSaving}>
              {isSaving ? <Loader2 className="animate-spin" /> : <ListChecks />}
              {isSaving ? "Saving" : "Mark as Processing"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
