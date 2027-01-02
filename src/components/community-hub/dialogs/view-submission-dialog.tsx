"use client";

import Image from "next/image";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { Ban, IdCard, ListChecks, MapPin, Store, UserCog, UserRound } from "lucide-react";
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
import SetBusinessStatus from "@/components/community-hub/set-business-status";
import MapView from "@/components/map-view";
import { useScrollReset } from "@/hooks/use-scroll-reset";
import { isAdminRole } from "@/lib/roles";
import { isWalkInId } from "@/lib/walk-in-id";
import { EncodedByNote, WalkInResidentInfo } from "@/components/walk-in/walk-in-details";
import { fetchFile } from "@/lib/storage";
import {
  businessCategoryLabel,
  statusBadgeVariant,
  handlerLabel,
  formatDate,
  formatOperatingHours,
  formatReferenceNumber,
} from "@/lib/pages/business";
import { getResidentProfile } from "@/actions/resident-profile";
import { formatResidentialAddress } from "@/lib/resident-address";
import type { BusinessWithOwner } from "@/actions/business";
import type { MediaItem } from "@/components/file-uploader";

interface ViewSubmissionDialogProps {
  business: BusinessWithOwner;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Called after an admin sets the status here, which also closes the dialog.
  onStatusSaved?: () => void;
  // Adds a button to the Set Status tab for going on with another business instead.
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

export default function ViewSubmissionDialog({
  business,
  open,
  onOpenChange,
  onStatusSaved,
  onSkip,
  isSkipping,
}: ViewSubmissionDialogProps) {
  const photos = business.photos as MediaItem[];
  const permit = business.permit as MediaItem[];

  const { user } = useUser();
  const isAdmin = isAdminRole(user?.publicMetadata?.role as string | undefined);
  const canSetStatus = isAdmin && (business.status === "Pending" || business.status === "Processing");

  const { data: profile, isLoading: isProfileLoading } = useQuery({
    queryKey: ["resident-profile", business.ownerId],
    queryFn: () => getResidentProfile(business.ownerId),
    enabled: open,
  });

  const contentRef = useScrollReset(business.id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent ref={contentRef} className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {business.name} ({formatReferenceNumber(business.id)})
          </DialogTitle>
          {isAdmin && <DialogDescription>Submitted by {business.ownerName}</DialogDescription>}
        </DialogHeader>

        {/* An admin starts over, with empty forms, when the business changes. */}
        <Tabs
          key={canSetStatus ? `${business.id}-${business.updatedAt.getTime()}` : business.id}
          defaultValue="business"
        >
          <TabsList className="w-full">
            <TabsTrigger value="business" className="flex-1" aria-label="Business Info">
              <Store />
              <span className="hidden sm:inline">Business Info</span>
            </TabsTrigger>
            <TabsTrigger value="owner" className="flex-1" aria-label="Owner Info">
              <IdCard />
              <span className="hidden sm:inline">Owner Info</span>
            </TabsTrigger>
            {canSetStatus && (
              <TabsTrigger value="status" className="flex-1" aria-label="Set Status">
                <ListChecks />
                <span className="hidden sm:inline">Set Status</span>
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="business" className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel>Reference No.</FieldLabel>
                <p className="text-sm font-medium">{formatReferenceNumber(business.id)}</p>
              </Field>
              <Field>
                <FieldLabel>Status</FieldLabel>
                <div>
                  <Badge variant={statusBadgeVariant(business.status)}>{business.status}</Badge>
                </div>
              </Field>
            </div>

            <EncodedByNote encoderName={business.encoderName} />

            {business.handlerName && (
              <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-3">
                <UserCog className="size-4 shrink-0 text-primary" />
                <p className="text-sm">
                  {handlerLabel(business.status)} <span className="font-semibold">{business.handlerName}</span>
                </p>
              </div>
            )}

            {business.status === "Rejected" &&
              (business.rejectionReason || (business.rejectionAttachments as MediaItem[]).length > 0) && (
                <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                  <div className="flex items-center gap-2">
                    <Ban className="size-4 text-destructive" />
                    <p className="text-sm font-semibold text-destructive">Rejected</p>
                  </div>

                  {business.rejectionReason && <p className="text-sm">{business.rejectionReason}</p>}

                  {(business.rejectionAttachments as MediaItem[]).length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">Attachments</p>
                      <MediaPreviewList items={business.rejectionAttachments as MediaItem[]} />
                    </div>
                  )}
                </div>
              )}

            <Field>
              <FieldLabel>Category</FieldLabel>
              <p className="text-sm">{businessCategoryLabel(business.category, business.customCategory)}</p>
            </Field>

            <Field>
              <FieldLabel>Description</FieldLabel>
              <p className="text-sm text-muted-foreground">{business.description}</p>
            </Field>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field>
                <FieldLabel>Contact Number</FieldLabel>
                <p className="text-sm">{business.contactNumber}</p>
              </Field>
              <Field>
                <FieldLabel>Social Media Link</FieldLabel>
                {business.socialMediaLink ? (
                  <a
                    href={business.socialMediaLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary underline underline-offset-4"
                  >
                    {business.socialMediaLink}
                  </a>
                ) : (
                  <p className="text-sm text-muted-foreground">—</p>
                )}
              </Field>
            </div>

            <Field>
              <FieldLabel>Operating Hours</FieldLabel>
              <p className="text-sm">{formatOperatingHours(business.operatingHours)}</p>
            </Field>

            {business.location && (
              <Field>
                <FieldLabel>Location</FieldLabel>
                <div className="space-y-2">
                  <div className="flex items-start gap-2 text-sm text-muted-foreground">
                    <MapPin className="mt-0.5 size-4 shrink-0" />
                    <span>{business.location.address || "Address unavailable"}</span>
                  </div>
                  <MapView location={business.location} />
                </div>
              </Field>
            )}

            {photos.length > 0 && (
              <Field>
                <FieldLabel>Photos</FieldLabel>
                <MediaPreviewList items={photos} />
              </Field>
            )}

            <Field>
              <FieldLabel>Business Permit</FieldLabel>
              <MediaPreviewList items={permit} />
            </Field>

            <Field>
              <FieldLabel>Submission Date</FieldLabel>
              <p className="text-sm">{formatDate(business.createdAt)}</p>
            </Field>
          </TabsContent>

          <TabsContent value="owner" className="space-y-4 pt-2">
            {isWalkInId(business.ownerId) ? (
              <WalkInResidentInfo id={business.ownerId} />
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
                    <p className="text-sm">{business.ownerEmail}</p>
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

            {!isWalkInId(business.ownerId) && (
              <DialogFooter>
                <Button asChild variant="outline">
                  <Link href={`/portal/profile/${business.ownerId}`} target="_blank" rel="noopener">
                    <UserRound />
                    View Profile
                  </Link>
                </Button>
              </DialogFooter>
            )}
          </TabsContent>

          {canSetStatus && (
            // Stays mounted, so going back to check the business keeps what was typed here.
            <TabsContent value="status" forceMount className="pt-2 data-[state=inactive]:hidden">
              <SetBusinessStatus
                business={business}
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
