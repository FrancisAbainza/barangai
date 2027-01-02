"use client";

import Image from "next/image";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { Ban, CalendarCheck, IdCard, Hourglass, ListChecks, Undo2, UserCog, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Field, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import MediaLightbox from "@/components/media-lightbox";
import MediaPreviewList from "@/components/media-preview-list";
import SetCourtReservationStatus from "@/components/court-reservation/set-court-reservation-status";
import ReceiptCheckResult from "@/components/receipt-check-result";
import { useScrollReset } from "@/hooks/use-scroll-reset";
import { formatPaymentReferenceNumber } from "@/lib/payment-receipt";
import { isAdminRole } from "@/lib/roles";
import { isWalkInId } from "@/lib/walk-in-id";
import { CashPaymentInfo, EncodedByNote, WalkInResidentInfo } from "@/components/walk-in/walk-in-details";
import { fetchFile } from "@/lib/storage";
import { getResidentProfile } from "@/actions/resident-profile";
import { formatResidentialAddress } from "@/lib/resident-address";
import type { CourtReservationWithRequester } from "@/actions/court-reservations";
import type { MediaItem } from "@/components/file-uploader";
import {
  statusBadgeVariant,
  handlerLabel,
  isAwaitingRefund,
  formatReferenceNumber,
  formatReservationTime,
  formatFee,
  formatReservationDate,
  formatSubmissionDate,
} from "@/lib/pages/court-reservations";

interface ViewCourtReservationDialogProps {
  reservation: CourtReservationWithRequester;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Called after an admin sets the status here, which also closes the dialog.
  onStatusSaved?: () => void;
  // Adds a button to the Set Status tab for going on with another reservation instead.
  onSkip?: () => void;
  isSkipping?: boolean;
}

function ValidIdPreview({ label, item }: { label: string; item: MediaItem | undefined }) {
  if (!item?.key) return null;
  const url = fetchFile(item.key);

  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <MediaLightbox src={url} alt={label} className="w-full">
        <div className="relative aspect-video w-full overflow-hidden rounded-md border">
          <Image src={url} alt={label} fill sizes="240px" className="object-cover" unoptimized />
        </div>
      </MediaLightbox>
    </Field>
  );
}

export default function ViewCourtReservationDialog({
  reservation,
  open,
  onOpenChange,
  onStatusSaved,
  onSkip,
  isSkipping,
}: ViewCourtReservationDialogProps) {
  const gcashPayment = reservation.gcashPayment as MediaItem[];
  const approvalAttachments = reservation.approvalAttachments as MediaItem[];
  const rejectionAttachments = reservation.rejectionAttachments as MediaItem[];
  const refundReceipt = reservation.refundReceipt as MediaItem[];
  const { user } = useUser();
  const isAdmin = isAdminRole(user?.publicMetadata?.role as string | undefined);
  const canSetStatus = isAdmin && (reservation.status === "Pending" || isAwaitingRefund(reservation));

  const { data: profile, isLoading: isProfileLoading } = useQuery({
    queryKey: ["resident-profile", reservation.requesterId],
    queryFn: () => getResidentProfile(reservation.requesterId),
    enabled: open,
  });

  const contentRef = useScrollReset(reservation.id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent ref={contentRef} className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Court Reservation ({formatReferenceNumber(reservation.id)})
          </DialogTitle>
          {isAdmin && <DialogDescription>Requested by {reservation.requesterName}</DialogDescription>}
        </DialogHeader>

        {/* An admin starts over, with empty forms, when the reservation changes. */}
        <Tabs
          key={canSetStatus ? `${reservation.id}-${reservation.updatedAt.getTime()}` : reservation.id}
          defaultValue="reservation"
        >
          <TabsList className="w-full">
            <TabsTrigger value="reservation" className="flex-1" aria-label="Reservation Info">
              <CalendarCheck />
              <span className="hidden sm:inline">Reservation Info</span>
            </TabsTrigger>
            <TabsTrigger value="requester" className="flex-1" aria-label="Requester Info">
              <IdCard />
              <span className="hidden sm:inline">Requester Info</span>
            </TabsTrigger>
            {canSetStatus && (
              <TabsTrigger value="status" className="flex-1" aria-label="Set Status">
                <ListChecks />
                <span className="hidden sm:inline">Set Status</span>
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="reservation" className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel>Reference No.</FieldLabel>
                <p className="text-sm font-medium">{formatReferenceNumber(reservation.id)}</p>
              </Field>
              <Field>
                <FieldLabel>Status</FieldLabel>
                <div>
                  <Badge variant={statusBadgeVariant(reservation.status)}>{reservation.status}</Badge>
                </div>
              </Field>
            </div>

            {reservation.status === "Expired" && (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                  <Hourglass className="size-4 shrink-0" />
                  <p className="text-sm font-semibold">
                    {isAwaitingRefund(reservation) ? "Expired - Needs Refund" : "Expired"}
                  </p>
                </div>
                <p className="text-sm">
                  This reservation expired because its date passed before the barangay reviewed it.
                  {isAwaitingRefund(reservation) &&
                    ` The payment of ${formatFee(Number(reservation.totalAmount))} needs to be refunded.`}
                </p>
              </div>
            )}

            <EncodedByNote encoderName={reservation.encoderName} />

            {reservation.handlerName && (
              <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-3">
                <UserCog className="size-4 shrink-0 text-primary" />
                <p className="text-sm">
                  {handlerLabel(reservation.status)}{" "}
                  <span className="font-semibold">{reservation.handlerName}</span>
                </p>
              </div>
            )}

            <Field>
              <FieldLabel>Date</FieldLabel>
              <p className="text-sm">{formatReservationDate(reservation.date)}</p>
            </Field>

            <Field>
              <FieldLabel>Time</FieldLabel>
              <p className="text-sm">{formatReservationTime(reservation)}</p>
            </Field>

            <Field>
              <FieldLabel>Purpose</FieldLabel>
              <p className="text-sm">{reservation.purpose}</p>
            </Field>

            <Field>
              <FieldLabel>Total Amount</FieldLabel>
              <p className="text-sm">{formatFee(Number(reservation.totalAmount))}</p>
            </Field>

            <CashPaymentInfo
              officialReceiptNumber={reservation.officialReceiptNumber}
              cashAmount={reservation.cashAmount}
            />

            {gcashPayment.length > 0 && (
              <Field>
                <FieldLabel>GCash Payment</FieldLabel>
                <MediaPreviewList items={gcashPayment} />
              </Field>
            )}

            {reservation.paymentReferenceNumber && (
              <Field>
                <FieldLabel>Payment Reference Number</FieldLabel>
                <p className="text-sm">{formatPaymentReferenceNumber(reservation.paymentReferenceNumber)}</p>
              </Field>
            )}

            {isAdmin && gcashPayment.length > 0 && <ReceiptCheckResult issues={reservation.receiptIssues} />}

            <Field>
              <FieldLabel>Submission Date</FieldLabel>
              <p className="text-sm">{formatSubmissionDate(reservation.createdAt)}</p>
            </Field>

            {(reservation.approvalMessage || approvalAttachments.length > 0) && (
              <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
                <div className="flex items-center gap-2">
                  <CalendarCheck className="size-4 text-primary" />
                  <p className="text-sm font-semibold text-primary">Approved</p>
                </div>

                {reservation.approvalMessage && <p className="text-sm">{reservation.approvalMessage}</p>}

                {approvalAttachments.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Attachments</p>
                    <MediaPreviewList items={approvalAttachments} />
                  </div>
                )}
              </div>
            )}

            {(reservation.rejectionReason || rejectionAttachments.length > 0) && (
              <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                <div className="flex items-center gap-2">
                  <Ban className="size-4 text-destructive" />
                  <p className="text-sm font-semibold text-destructive">Rejected</p>
                </div>

                {reservation.rejectionReason && <p className="text-sm">{reservation.rejectionReason}</p>}

                {rejectionAttachments.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Attachments</p>
                    <MediaPreviewList items={rejectionAttachments} />
                  </div>
                )}
              </div>
            )}

            {reservation.status === "Refunded" && (
              <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-950/40">
                <div className="flex items-center gap-2 text-blue-800 dark:text-blue-300">
                  <Undo2 className="size-4" />
                  <p className="text-sm font-semibold">Refunded</p>
                </div>

                {reservation.refundNote && <p className="text-sm">{reservation.refundNote}</p>}

                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Refund Receipt</p>
                  <MediaPreviewList items={refundReceipt} />
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="requester" className="space-y-4 pt-2">
            {isWalkInId(reservation.requesterId) ? (
              <WalkInResidentInfo id={reservation.requesterId} />
            ) : isProfileLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : !profile ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
                <UserCog className="size-6" />
                This account belongs to an admin.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Field>
                    <FieldLabel>Full Name</FieldLabel>
                    <p className="text-sm">
                      {[profile.firstName, profile.middleName, profile.lastName, profile.extensionName].filter(Boolean).join(" ")}
                    </p>
                  </Field>
                  <Field>
                    <FieldLabel>Email</FieldLabel>
                    <p className="text-sm">{reservation.requesterEmail}</p>
                  </Field>
                  <Field>
                    <FieldLabel>Mobile Number</FieldLabel>
                    <p className="text-sm">{profile.mobileNumber || "—"}</p>
                  </Field>
                  <Field>
                    <FieldLabel>Profile Status</FieldLabel>
                    <div>
                      <Badge
                        variant={
                          profile.status === "Verified"
                            ? "success"
                            : profile.status === "Deleted"
                              ? "destructive"
                              : "warning"
                        }
                      >
                        {profile.status}
                      </Badge>
                    </div>
                  </Field>
                  <Field>
                    <FieldLabel>Birthdate</FieldLabel>
                    <p className="text-sm">
                      {profile.dateOfBirth ? formatReservationDate(profile.dateOfBirth) : "—"}
                    </p>
                  </Field>
                  <Field>
                    <FieldLabel>Sex</FieldLabel>
                    <p className="text-sm">{profile.sex || "—"}</p>
                  </Field>
                  <Field>
                    <FieldLabel>Civil Status</FieldLabel>
                    <p className="text-sm">{profile.civilStatus || "—"}</p>
                  </Field>
                  <Field>
                    <FieldLabel>Sector Code</FieldLabel>
                    <p className="text-sm">{profile.sectorCode || "—"}</p>
                  </Field>
                </div>

                <Field>
                  <FieldLabel>Residential Address</FieldLabel>
                  <p className="text-sm">{formatResidentialAddress(profile) || "—"}</p>
                </Field>

                <Field>
                  <FieldLabel>Valid ID Type</FieldLabel>
                  <p className="text-sm">{profile.validIdType}</p>
                </Field>

                <div className="grid grid-cols-2 gap-4">
                  <ValidIdPreview
                    label="Valid ID (Front)"
                    item={(profile.validIdFront as MediaItem[])[0]}
                  />
                  <ValidIdPreview label="Valid ID (Back)" item={(profile.validIdBack as MediaItem[])[0]} />
                </div>
              </>
            )}

            {!isWalkInId(reservation.requesterId) && (
              <DialogFooter>
                <Button asChild variant="outline">
                  <Link href={`/portal/profile/${reservation.requesterId}`} target="_blank" rel="noopener">
                    <UserRound />
                    View Profile
                  </Link>
                </Button>
              </DialogFooter>
            )}
          </TabsContent>

          {canSetStatus && (
            // Stays mounted, so going back to check the reservation keeps what was typed here.
            <TabsContent value="status" forceMount className="pt-2 data-[state=inactive]:hidden">
              <SetCourtReservationStatus
                reservation={reservation}
                onSaved={() => {
                  onOpenChange(false);
                  onStatusSaved?.();
                }}
                onSkip={onSkip}
                isSkipping={isSkipping}
              />
            </TabsContent>
          )}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
