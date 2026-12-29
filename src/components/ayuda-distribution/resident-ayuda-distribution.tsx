"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BookOpenCheck, CalendarDays, HandHeart, MapPin, Ticket } from "lucide-react";
import { getMyAyuda } from "@/actions/ayuda";
import EmptyState from "@/components/empty-state";
import MapView from "@/components/map-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useViewParam } from "@/hooks/use-view-param";
import type { MyAyuda } from "@/lib/ayuda";
import { formatDay, formatSchedule, formatStubNumber, getGroupNoun } from "@/lib/pages/ayuda";
import { formatDateTime } from "@/lib/utils";

function getStatus({ claimStatus, programStatus }: MyAyuda) {
  if (claimStatus === "Claimed") return { label: "Claimed", variant: "secondary" } as const;
  if (programStatus === "Cancelled") return { label: "Cancelled", variant: "destructive" } as const;
  if (programStatus === "Completed") return { label: "Not claimed", variant: "outline" } as const;
  return { label: "To claim", variant: "default" } as const;
}

export default function ResidentAyudaDistribution() {
  const [viewId, setViewId] = useViewParam();
  const {
    data: programs,
    isLoading,
    isLoadingError,
  } = useQuery({
    queryKey: ["ayuda", "mine"],
    queryFn: () => getMyAyuda(),
  });
  const viewed = programs?.find(({ id }) => id === viewId);

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    );
  }
  if (isLoadingError) {
    return (
      <EmptyState
        icon={HandHeart}
        title="Your ayuda couldn't be loaded"
        description="Check your connection and refresh the page."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl bg-nameplate p-6 text-sm text-primary-foreground shadow-sm [--ring:white] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <HandHeart className="size-6" />
          </div>
          <div>
            <p className="text-base font-semibold leading-tight">How are beneficiaries chosen?</p>
            <p>
              The barangay chooses beneficiaries from its records, based on each program&apos;s rules. If you think you
              should be on a list, ask at the Barangay Hall.
            </p>
          </div>
        </div>
        <Button size="sm" asChild className="bg-white text-primary-deep hover:bg-white/90">
          <Link href="/portal/how-to#ayuda">
            <BookOpenCheck />
            How to claim
          </Link>
        </Button>
      </div>

      {!programs?.length ? (
        <EmptyState
          icon={HandHeart}
          title="No ayuda for you right now"
          description="When you or your family are on a program's list, the stub number and schedule will appear here."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {programs.map((program) => {
            const status = getStatus(program);
            return (
              <button
                key={program.id}
                type="button"
                onClick={() => setViewId(program.id)}
                className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 text-left shadow-sm outline-none transition-colors hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{program.name}</p>
                    <p className="text-sm text-muted-foreground">{program.assistance}</p>
                  </div>
                  <Badge variant={status.variant} className="shrink-0">
                    {status.label}
                  </Badge>
                </div>
                <div className="space-y-1 text-sm text-muted-foreground">
                  {program.stubNumber !== null && (
                    <p className="flex items-center gap-2 font-medium text-foreground">
                      <Ticket className="size-4 shrink-0" />
                      {formatStubNumber(program.id, program.stubNumber)}
                    </p>
                  )}
                  <p className="flex items-center gap-2">
                    <CalendarDays className="size-4 shrink-0" />
                    {formatSchedule(program)}
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin className="size-4 shrink-0" />
                    {program.venue}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {viewed && <MyAyudaDialog program={viewed} onClose={() => setViewId(null)} />}
    </div>
  );
}

function MyAyudaDialog({ program, onClose }: { program: MyAyuda; onClose: () => void }) {
  const status = getStatus(program);
  const isToClaim = program.programStatus === "Scheduled" && program.claimStatus === "Unclaimed";
  const groupNoun = getGroupNoun(program.givenTo);
  const rows = [
    ["Assistance", program.assistance],
    ["Schedule", formatSchedule(program)],
    ["Venue", program.venue],
    ["Claim Deadline", program.claimDeadline && formatDay(program.claimDeadline)],
    ["Claimed", program.claimedAt && formatDateTime(program.claimedAt)],
    ["Claimed By", program.representativeName ?? program.claimedByMember],
    ["Who Can Claim", groupNoun && isToClaim && program.claimants.join("\n")],
    ["Reason for Cancelling", program.programStatus === "Cancelled" && program.cancellationReason],
  ].filter(([, value]) => value);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{program.name}</DialogTitle>
          <DialogDescription asChild>
            <div>
              <Badge variant={status.variant}>{status.label}</Badge>
            </div>
          </DialogDescription>
        </DialogHeader>

        {isToClaim && program.stubNumber !== null && (
          <div className="rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 p-4 text-center">
            <p className="text-sm text-muted-foreground">{groupNoun ? `Your ${groupNoun}'s stub number` : "Your stub number"}</p>
            <p className="text-3xl font-bold tracking-tight tabular-nums">
              {formatStubNumber(program.id, program.stubNumber)}
            </p>
          </div>
        )}
        {program.description && <p className="text-sm whitespace-pre-wrap">{program.description}</p>}

        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={String(label)} className="min-w-0">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium break-words whitespace-pre-line">{value}</dd>
            </div>
          ))}
        </dl>

        {program.programStatus !== "Cancelled" && program.location && (
          <div className="space-y-2 text-sm">
            <p className="text-muted-foreground">Location</p>
            {program.location.address && <p className="font-medium">{program.location.address}</p>}
            <MapView location={program.location} />
          </div>
        )}

        {isToClaim && (
          <div className="rounded-lg bg-muted/50 p-3 text-sm">
            <p className="font-medium">What to bring</p>
            <ul className="list-disc pl-5 text-muted-foreground">
              <li>Your physical stub or digital stub (the stub number above)</li>
              <li>A valid ID</li>
            </ul>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
