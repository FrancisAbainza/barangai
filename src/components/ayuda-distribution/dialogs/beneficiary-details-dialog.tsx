"use client";

import type { ReactNode } from "react";
import type { AyudaBeneficiaryRow } from "@/actions/ayuda";
import type { MediaItem } from "@/components/file-uploader";
import MediaPreviewList from "@/components/media-preview-list";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AyudaProgram } from "@/db/schema";
import {
  beneficiaryStatusBadgeVariant,
  formatAllMembers,
  formatDay,
  formatRecipientName,
  formatStubNumber,
} from "@/lib/pages/ayuda";
import { formatDateTime } from "@/lib/utils";

interface BeneficiaryDetailsDialogProps {
  program: AyudaProgram;
  beneficiary: AyudaBeneficiaryRow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function BeneficiaryDetailsDialog({
  program,
  beneficiary,
  open,
  onOpenChange,
}: BeneficiaryDetailsDialogProps) {
  const toStub = (stubNumber: number) => formatStubNumber(program.id, stubNumber);
  const rows: [string, ReactNode][] = [
    ["Stub Number", beneficiary.stubNumber && toStub(beneficiary.stubNumber)],
    ["Cancelled Stubs", beneficiary.previousStubNumbers.map(toStub).join(", ")],
    ["Address", beneficiary.address],
    ["Household Number", beneficiary.householdNumber],
    ["Family Number", beneficiary.familyNumber],
    ["Members", program.givenTo !== "Person" && formatAllMembers(beneficiary, "\n")],
    ["Date of Birth", beneficiary.dateOfBirth && formatDay(beneficiary.dateOfBirth)],
    ["Sector", beneficiary.sectorCode],
    ["Mobile Number", beneficiary.mobileNumber],
    ["Reason Removed", beneficiary.status === "Removed" && beneficiary.removalReason],
    ["Claimed", beneficiary.claimedAt && formatDateTime(beneficiary.claimedAt)],
    ["Released By", beneficiary.releasedByName],
    ["Verified By", beneficiary.verificationMethod],
    ["Verification Note", beneficiary.verificationNote],
    ["Claimed By", beneficiary.claimedByMember],
    ["Representative", beneficiary.representativeName],
    ["Reason for Representative", beneficiary.representativeReason],
    ["Approved By", beneficiary.approvedBy],
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{formatRecipientName(program.givenTo, beneficiary)}</DialogTitle>
          <DialogDescription asChild>
            <div>
              <Badge variant={beneficiaryStatusBadgeVariant(beneficiary.status)}>{beneficiary.status}</Badge>
            </div>
          </DialogDescription>
        </DialogHeader>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          {rows
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium break-words whitespace-pre-line">{value}</dd>
              </div>
            ))}
        </dl>
        {beneficiary.authorizationDocuments.length > 0 && (
          <div className="min-w-0 space-y-2">
            <p className="text-sm text-muted-foreground">Authorization Documents</p>
            <MediaPreviewList items={beneficiary.authorizationDocuments as MediaItem[]} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
