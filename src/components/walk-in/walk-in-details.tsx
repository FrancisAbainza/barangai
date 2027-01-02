"use client";

import { useQuery } from "@tanstack/react-query";
import { UserRoundPlus } from "lucide-react";
import { getWalkInResident } from "@/actions/walk-ins";
import { Badge } from "@/components/ui/badge";
import { Field, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import type { CourtReservation } from "@/db/schema";
import { formatDay } from "@/lib/pages/ayuda";
import { formatDocumentRequestFee } from "@/lib/pages/document-requests";

// Shown beside the author's name in the admin tables.
export function WalkInBadge({ encodedBy }: { encodedBy: string | null }) {
  return encodedBy && <Badge variant="outline">Walk-in</Badge>;
}

export function EncodedByNote({ encoderName }: { encoderName: string | null }) {
  return (
    encoderName && (
      <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-3">
        <UserRoundPlus className="size-4 shrink-0 text-primary" />
        <p className="text-sm">
          Walk-in, encoded by <span className="font-semibold">{encoderName}</span>
        </p>
      </div>
    )
  );
}

export function CashPaymentInfo({
  officialReceiptNumber,
  cashAmount,
}: Pick<CourtReservation, "officialReceiptNumber" | "cashAmount">) {
  return (
    officialReceiptNumber && (
      <div className="grid grid-cols-2 gap-4">
        <Field>
          <FieldLabel>Paid in Cash</FieldLabel>
          <p className="text-sm">{formatDocumentRequestFee(Number(cashAmount))}</p>
        </Field>
        <Field>
          <FieldLabel>Official Receipt Number</FieldLabel>
          <p className="text-sm wrap-break-word">{officialReceiptNumber}</p>
        </Field>
      </div>
    )
  );
}

// For a walk-in resident without an account, in place of their profile.
export function WalkInResidentInfo({ id }: { id: string }) {
  const { data: resident, isLoading } = useQuery({
    queryKey: ["walk-in-resident", id],
    queryFn: () => getWalkInResident(id),
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    );
  }
  if (!resident) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">This resident&apos;s details couldn&apos;t be loaded.</p>
    );
  }

  const details = [
    {
      label: "Full Name",
      value: [resident.firstName, resident.middleName, resident.lastName, resident.extensionName]
        .filter(Boolean)
        .join(" "),
    },
    { label: "Email", value: resident.email },
    { label: "Mobile Number", value: resident.mobileNumber },
    { label: "Birthdate", value: resident.dateOfBirth && formatDay(resident.dateOfBirth) },
    { label: "Sex", value: resident.sex },
    { label: "Civil Status", value: resident.civilStatus },
    { label: "Sector Code", value: resident.sectorCode },
  ];

  return (
    <>
      <p className="text-sm text-muted-foreground">
        A walk-in resident without a linked account. These details are from the RBIM.
      </p>
      <div className="grid grid-cols-2 gap-4">
        {details.map(({ label, value }) => (
          <Field key={label}>
            <FieldLabel>{label}</FieldLabel>
            <p className="text-sm wrap-break-word">{value || "—"}</p>
          </Field>
        ))}
      </div>
      <Field>
        <FieldLabel>Residential Address</FieldLabel>
        <p className="text-sm">{resident.address || "—"}</p>
      </Field>
    </>
  );
}
