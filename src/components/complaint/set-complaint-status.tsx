"use client";

import type { ReactNode } from "react";
import ComplaintDismissalForm from "@/components/complaint/forms/complaint-dismissal-form";
import ComplaintResolutionForm from "@/components/complaint/forms/complaint-resolution-form";
import SetStatusTab, { StatusConfirmation, type SetStatusProps } from "@/components/set-status-tab";
import type { Complaint } from "@/db/schema";
import { useSetComplaintStatus } from "@/hooks/use-set-complaint-status";

// For a Pending or In Progress complaint.
export default function SetComplaintStatus({
  complaint,
  onSaved,
  ...skipProps
}: SetStatusProps & { complaint: Complaint }) {
  const { saveStatus, isSaving } = useSetComplaintStatus(complaint, onSaved);

  const options = [
    {
      status: "In Progress",
      content: (skipButton: ReactNode) => (
        <StatusConfirmation
          description="For a complaint that you've started acting on. It stays in the complaints to review, so you can set it to Resolved when it's done."
          submitLabel="Mark as In Progress"
          onSubmit={() => saveStatus({ status: "In Progress" })}
          isSaving={isSaving}
          secondaryButton={skipButton}
        />
      ),
    },
    {
      status: "Resolved",
      content: (skipButton: ReactNode) => (
        <ComplaintResolutionForm
          onSubmit={(data) => saveStatus({ status: "Resolved", ...data })}
          secondaryButton={skipButton}
        />
      ),
    },
    {
      status: "Dismissed",
      content: (skipButton: ReactNode) => (
        <ComplaintDismissalForm
          onSubmit={({ reason, attachments }) => saveStatus({ status: "Dismissed", message: reason, attachments })}
          secondaryButton={skipButton}
        />
      ),
    },
  ];

  return (
    <SetStatusTab
      label="Set this complaint to"
      options={options.filter(({ status }) => status !== complaint.status)}
      isSaving={isSaving}
      {...skipProps}
    />
  );
}
