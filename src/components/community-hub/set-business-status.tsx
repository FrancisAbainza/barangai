"use client";

import type { ReactNode } from "react";
import { BadgeCheck } from "lucide-react";
import BusinessRejectionForm from "@/components/community-hub/forms/business-rejection-form";
import SetStatusTab, { StatusConfirmation, type SetStatusProps } from "@/components/set-status-tab";
import type { Business } from "@/db/schema";
import { useSetBusinessStatus } from "@/hooks/use-set-business-status";

// For a Pending or Processing business.
export default function SetBusinessStatus({
  business,
  onSaved,
  ...skipProps
}: SetStatusProps & { business: Business }) {
  const { saveStatus, isSaving } = useSetBusinessStatus(business, onSaved);

  const options = [
    {
      status: "Verified",
      content: (skipButton: ReactNode) => (
        <StatusConfirmation
          description="Lists the business in the Community Hub, where every resident can see it. Check the business permit in Business Info first."
          submitLabel="Verify Business"
          icon={BadgeCheck}
          onSubmit={() => saveStatus({ status: "Verified" })}
          isSaving={isSaving}
          secondaryButton={skipButton}
        />
      ),
    },
    {
      status: "Processing",
      content: (skipButton: ReactNode) => (
        <StatusConfirmation
          description="For a business that you're still checking. It stays in the businesses to review, so you can set it to Verified when you're done."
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
        <BusinessRejectionForm
          onSubmit={({ reason, attachments }) => saveStatus({ status: "Rejected", message: reason, attachments })}
          secondaryButton={skipButton}
        />
      ),
    },
  ];

  return (
    <SetStatusTab
      label="Set this business to"
      options={options.filter(({ status }) => status !== business.status)}
      isSaving={isSaving}
      {...skipProps}
    />
  );
}
