"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, FileText, IdCard, ListChecks, PackageCheck, UserCog, UserRound } from "lucide-react";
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
import ExcessRefundDetails from "@/components/excess-refund/excess-refund-details";
import ReceiptCheckResult from "@/components/receipt-check-result";
import SetDocumentRequestStatus from "@/components/document-request/set-document-request-status";
import { useScrollReset } from "@/hooks/use-scroll-reset";
import { formatPaymentReferenceNumber } from "@/lib/payment-receipt";
import { isAdminRole } from "@/lib/roles";
import { isWalkInId } from "@/lib/walk-in-id";
import { CashPaymentInfo, EncodedByNote, WalkInResidentInfo } from "@/components/walk-in/walk-in-details";
import { fetchFile } from "@/lib/storage";
import {
  statusBadgeVariant,
  handlerLabel,
  formatDate,
  formatDateTime,
  formatReferenceNumber,
  ONLINE_SOFT_COPY_DELIVERY_METHOD,
} from "@/lib/pages/document-requests";
import { getResidentProfile } from "@/actions/resident-profile";
import { formatResidentialAddress } from "@/lib/resident-address";
import { claimSoftCopyDocumentRequest, type DocumentRequestWithRequester } from "@/actions/document-requests";
import type { MediaItem } from "@/components/file-uploader";
import { isPaidClearancePurpose } from "@/schemas/clearance-document-request-schema";

interface ViewDocumentRequestDialogProps {
  request: DocumentRequestWithRequester;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Called after an admin sets the status here, which also closes the dialog.
  onStatusSaved?: () => void;
  // Adds a button to the Set Status tab for going on with another request instead.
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

export default function ViewDocumentRequestDialog({
  request,
  open,
  onOpenChange,
  onStatusSaved,
  onSkip,
  isSkipping,
}: ViewDocumentRequestDialogProps) {
  const paymentReceipt = request.paymentReceipt as MediaItem[];
  const supportingDocuments = request.supportingDocuments as MediaItem[];
  const proofOfEligibility = request.proofOfEligibility as MediaItem[];
  const pickupAttachments = request.pickupAttachments as MediaItem[];
  const rejectionAttachments = request.rejectionAttachments as MediaItem[];

  const { data: profile, isLoading: isProfileLoading } = useQuery({
    queryKey: ["resident-profile", request.requesterId],
    queryFn: () => getResidentProfile(request.requesterId),
    enabled: open,
  });

  // An online soft copy counts as claimed once its requester opens it while it's Ready for Pickup.
  const { user } = useUser();
  const isAdmin = isAdminRole(user?.publicMetadata?.role as string | undefined);
  const canSetStatus = isAdmin && (request.status === "Pending" || request.status === "Processing");
  const queryClient = useQueryClient();
  const { mutate: claimSoftCopy } = useMutation({
    mutationFn: () => claimSoftCopyDocumentRequest(request.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["document-requests"] }),
  });
  const shouldClaimSoftCopy =
    open &&
    request.requesterId === user?.id &&
    request.status === "Ready for Pickup" &&
    request.receiveVia === ONLINE_SOFT_COPY_DELIVERY_METHOD;

  useEffect(() => {
    if (shouldClaimSoftCopy) claimSoftCopy();
  }, [shouldClaimSoftCopy, claimSoftCopy]);

  const contentRef = useScrollReset(request.id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent ref={contentRef} className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {request.documentType} Request ({formatReferenceNumber(request.id)})
          </DialogTitle>
          {isAdmin && (
            <DialogDescription>Requested by {request.requesterName}</DialogDescription>
          )}
        </DialogHeader>

        {/* An admin starts over, with empty forms, when the request changes. Not a resident, whose
            soft copy becomes Claimed while they may have it open. */}
        <Tabs
          key={canSetStatus ? `${request.id}-${request.updatedAt.getTime()}` : request.id}
          defaultValue="request"
        >
          <TabsList className="w-full">
            <TabsTrigger value="request" className="flex-1" aria-label="Request Info">
              <FileText />
              <span className="hidden sm:inline">Request Info</span>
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

          <TabsContent value="request" className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel>Reference No.</FieldLabel>
                <p className="text-sm font-medium">{formatReferenceNumber(request.id)}</p>
              </Field>
              <Field>
                <FieldLabel>Status</FieldLabel>
                <div>
                  <Badge variant={statusBadgeVariant(request.status)}>{request.status}</Badge>
                </div>
              </Field>
            </div>

            <EncodedByNote encoderName={request.encoderName} />

            {request.handlerName && (
              <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-3">
                <UserCog className="size-4 shrink-0 text-primary" />
                <p className="text-sm">
                  {handlerLabel(request.status)} <span className="font-semibold">{request.handlerName}</span>
                </p>
              </div>
            )}

            <Field>
              <FieldLabel>Purpose</FieldLabel>
              <p className="text-sm">
                {request.purpose === "Other" ? request.otherPurpose : request.purpose}
              </p>
            </Field>

            {((request.documentType === "Barangay Clearance" &&
              isPaidClearancePurpose(request.purpose)) ||
              request.documentType === "Additional Transactions") && (
              <Field>
                <FieldLabel>Eligible for Free Certification</FieldLabel>
                <p className="text-sm">
                  {request.eligibleForFreeCertification ? "Yes" : "No"}
                </p>
              </Field>
            )}

            {request.situationDescription && (
              <Field>
                <FieldLabel>Brief Description of the Situation</FieldLabel>
                <p className="text-sm text-muted-foreground">{request.situationDescription}</p>
              </Field>
            )}

            <CashPaymentInfo
              officialReceiptNumber={request.officialReceiptNumber}
              cashAmount={request.cashAmount}
            />

            {paymentReceipt.length > 0 && (
              <Field>
                <FieldLabel>Payment Receipt</FieldLabel>
                <MediaPreviewList items={paymentReceipt} />
              </Field>
            )}

            {request.paymentReferenceNumber && (
              <Field>
                <FieldLabel>Payment Reference Number</FieldLabel>
                <p className="text-sm">{formatPaymentReferenceNumber(request.paymentReferenceNumber)}</p>
              </Field>
            )}

            {isAdmin && paymentReceipt.length > 0 && <ReceiptCheckResult issues={request.receiptIssues} />}

            <ExcessRefundDetails excessRefund={request.excessRefund} />

            {supportingDocuments.length > 0 && (
              <Field>
                <FieldLabel>Supporting Documents</FieldLabel>
                <MediaPreviewList items={supportingDocuments} />
              </Field>
            )}

            {proofOfEligibility.length > 0 && (
              <Field>
                <FieldLabel>Proof of Eligibility</FieldLabel>
                <MediaPreviewList items={proofOfEligibility} />
              </Field>
            )}

            <Field>
              <FieldLabel>Receive Document Via</FieldLabel>
              <p className="text-sm">{request.receiveVia}</p>
            </Field>

            <Field>
              <FieldLabel>Submission Date</FieldLabel>
              <p className="text-sm">{formatDate(request.createdAt)}</p>
            </Field>

            {request.claimedAt && (
              <Field>
                <FieldLabel>Claimed On</FieldLabel>
                <p className="text-sm">{formatDateTime(request.claimedAt)}</p>
              </Field>
            )}

            {(request.pickupMessage || pickupAttachments.length > 0) && (
              <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
                <div className="flex items-center gap-2">
                  <PackageCheck className="size-4 text-primary" />
                  <p className="text-sm font-semibold text-primary">
                    {request.status === "Expired" ? "Expired - Pickup Details" : "Ready for Pickup"}
                  </p>
                </div>

                {request.pickupMessage && <p className="text-sm">{request.pickupMessage}</p>}

                {pickupAttachments.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Attachments</p>
                    <MediaPreviewList items={pickupAttachments} />
                  </div>
                )}
              </div>
            )}

            {(request.rejectionReason || rejectionAttachments.length > 0) && (
              <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                <div className="flex items-center gap-2">
                  <Ban className="size-4 text-destructive" />
                  <p className="text-sm font-semibold text-destructive">Rejected</p>
                </div>

                {request.rejectionReason && <p className="text-sm">{request.rejectionReason}</p>}

                {rejectionAttachments.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Attachments</p>
                    <MediaPreviewList items={rejectionAttachments} />
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="requester" className="space-y-4 pt-2">
            {isWalkInId(request.requesterId) ? (
              <WalkInResidentInfo id={request.requesterId} />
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
                    <p className="text-sm">{request.requesterEmail}</p>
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
                      {profile.dateOfBirth ? formatDate(profile.dateOfBirth) : "—"}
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

            {!isWalkInId(request.requesterId) && (
              <DialogFooter>
                <Button asChild variant="outline">
                  <Link href={`/portal/profile/${request.requesterId}`} target="_blank" rel="noopener">
                    <UserRound />
                    View Profile
                  </Link>
                </Button>
              </DialogFooter>
            )}
          </TabsContent>

          {canSetStatus && (
            // Stays mounted, so going back to check the request keeps what was typed here.
            <TabsContent value="status" forceMount className="pt-2 data-[state=inactive]:hidden">
              <SetDocumentRequestStatus
                request={request}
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
