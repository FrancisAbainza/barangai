"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Ban,
  BellRing,
  CheckCheck,
  CircleCheck,
  Hourglass,
  MapPin,
  Megaphone,
  MoreHorizontal,
  Pencil,
  Phone,
  Printer,
  ScrollText,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import { useUser } from "@clerk/nextjs";
import { toast } from "sonner";
import {
  cancelAyudaProgram,
  clearAyudaMasterlist,
  completeAyudaProgram,
  deleteAyudaProgram,
  getAyudaMobileNumbers,
  getAyudaProgram,
  publishAyudaProgram,
  remindUnclaimedAyuda,
} from "@/actions/ayuda";
import RecordAuditLogsDialog from "@/components/audit-logs/record-audit-logs-dialog";
import BeneficiariesTable from "@/components/ayuda-distribution/beneficiaries-table";
import AddFromRbimDialog from "@/components/ayuda-distribution/dialogs/add-from-rbim-dialog";
import ConfirmDialog from "@/components/ayuda-distribution/dialogs/confirm-dialog";
import EditAyudaProgramDialog from "@/components/ayuda-distribution/dialogs/edit-ayuda-program-dialog";
import ReasonDialog from "@/components/ayuda-distribution/dialogs/reason-dialog";
import MapView from "@/components/map-view";
import { NotFoundMessage } from "@/components/not-found-message";
import StatCard from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import type { AyudaProgram } from "@/db/schema";
import { getPortalDialogHref } from "@/features/assistant/portal-dialogs";
import { useAyudaMutation } from "@/hooks/use-ayuda-mutation";
import { formatDay, formatRecipientCount, formatSchedule, getScheduleError, isOpenProgram, programStatusBadgeVariant } from "@/lib/pages/ayuda";
import { isSuperAdminRole } from "@/lib/roles";

type OpenDialog =
  | "rbim"
  | "clear"
  | "edit"
  | "location"
  | "publish"
  | "remind"
  | "complete"
  | "cancel"
  | "delete"
  | "audit"
  | null;

const LISTED_DESCRIPTIONS: Record<AyudaProgram["givenTo"], string> = {
  Person: "On the masterlist",
  Household: "Households on the masterlist",
  Family: "Families on the masterlist",
};

// The news form with the schedule filled in. It names no beneficiaries.
function getAnnouncementHref(program: AyudaProgram) {
  return getPortalDialogHref("create-news", {
    title: `Ayuda Distribution: ${program.name}`,
    category: "Announcement",
    content: [
      `The barangay will distribute ayuda to the listed beneficiaries of ${program.name}.`,
      `Assistance: ${program.assistance}\nSchedule: ${formatSchedule(program)}\nVenue: ${program.venue}\nClaim deadline: ${formatDay(program.claimDeadline!)}`,
      "Bring your stub and a valid ID. Beneficiaries with a portal account can see their stub number on the Ayuda Distribution page.",
    ].join("\n\n"),
  });
}

export default function AyudaProgramDetail({ programId }: { programId: number }) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const { run, isPending } = useAyudaMutation();
  const router = useRouter();
  const { user } = useUser();
  const isSuperAdmin = isSuperAdminRole(user?.publicMetadata?.role as string | undefined);

  const {
    data: program,
    isLoading,
    isLoadingError,
  } = useQuery({
    queryKey: ["ayuda", "program", programId],
    queryFn: () => getAyudaProgram(programId),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (isLoadingError) return <p className="text-sm text-destructive">This program couldn&apos;t be loaded. Refresh the page.</p>;
  if (!program) return <NotFoundMessage />;

  const isDraft = program.status === "Draft";
  const isScheduled = program.status === "Scheduled";
  const unclaimed = program.listed - program.claimed;
  const scheduleError = getScheduleError(program);
  const dialogProps = (id: OpenDialog) => ({
    open: dialog === id,
    onOpenChange: (open: boolean) => setDialog(open ? id : null),
  });

  async function copyMobileNumbers() {
    try {
      const numbers = await getAyudaMobileNumbers(programId);
      if (numbers.length === 0) {
        toast.info("No unclaimed beneficiary has a mobile number.");
        return;
      }
      await navigator.clipboard.writeText(numbers.join(", "));
      toast.success(`Copied ${numbers.length} mobile ${numbers.length === 1 ? "number" : "numbers"}.`);
    } catch {
      toast.error("The mobile numbers couldn't be copied. Please try again.");
    }
  }

  const facts = [
    ["Assistance", program.assistance],
    ["Schedule", formatSchedule(program)],
    ["Venue", program.venue ?? "Not set yet"],
    ["Claim Deadline", program.claimDeadline ? formatDay(program.claimDeadline) : "Not set yet"],
    ["Given To", `Each ${program.givenTo.toLowerCase()}`],
  ];

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/portal/ayuda-distribution">
          <ArrowLeft />
          All programs
        </Link>
      </Button>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <Badge variant={programStatusBadgeVariant(program.status)}>{program.status}</Badge>
          <h1 className="text-2xl font-bold tracking-tight break-words sm:text-3xl">{program.name}</h1>
          {program.description && (
            <p className="max-w-prose text-sm whitespace-pre-wrap text-muted-foreground">{program.description}</p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          {isDraft && (
            <Button onClick={() => setDialog("publish")} disabled={!!scheduleError || program.listed === 0}>
              <Send />
              Publish
            </Button>
          )}
          {!isDraft && program.listed > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <Printer />
                  Print
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto">
                {[
                  ["Stubs", "stubs"],
                  ["Logbook", "logbook"],
                  ["Unclaimed list", "unclaimed"],
                ].map(([label, document]) => (
                  <DropdownMenuItem key={document} asChild>
                    <a href={`/ayuda-print/${program.id}?document=${document}`} target="_blank" rel="noopener">
                      {label}
                    </a>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {isScheduled && (
            <Button variant="outline" onClick={() => setDialog("complete")}>
              <CheckCheck />
              Complete
            </Button>
          )}
          {(isOpenProgram(program.status) || isSuperAdmin) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon">
                  <MoreHorizontal />
                  <span className="sr-only">More program actions</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto">
                {isOpenProgram(program.status) && (
                  <DropdownMenuItem onSelect={() => setDialog("edit")}>
                    <Pencil />
                    Edit program
                  </DropdownMenuItem>
                )}
                {isScheduled && (
                  <>
                    <DropdownMenuItem asChild>
                      <Link href={getAnnouncementHref(program)}>
                        <Megaphone />
                        Post announcement
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setDialog("remind")} disabled={unclaimed === 0}>
                      <BellRing />
                      Remind unclaimed
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={copyMobileNumbers} disabled={unclaimed === 0}>
                      <Phone />
                      Copy unclaimed mobile numbers
                    </DropdownMenuItem>
                  </>
                )}
                {isSuperAdmin && (
                  <DropdownMenuItem onSelect={() => setDialog("audit")}>
                    <ScrollText />
                    Audit Logs
                  </DropdownMenuItem>
                )}
                {isOpenProgram(program.status) && <DropdownMenuSeparator />}
                {isDraft && (
                  <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
                    <Trash2 />
                    Delete draft
                  </DropdownMenuItem>
                )}
                {isScheduled && (
                  <DropdownMenuItem variant="destructive" onSelect={() => setDialog("cancel")}>
                    <Ban />
                    Cancel program
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {isDraft && (
        <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
          {program.listed === 0
            ? "Add beneficiaries to the masterlist, then publish the program."
            : (scheduleError ?? "Check the masterlist, then publish to give everyone a stub number and notify them.")}
        </p>
      )}
      {program.status === "Cancelled" && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          Reason for cancelling: {program.cancellationReason}
        </p>
      )}

      <dl className="grid gap-4 rounded-xl border bg-card p-4 text-sm shadow-sm sm:grid-cols-2 lg:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium break-words">{value}</dd>
          </div>
        ))}
        {program.location && (
          <div className="min-w-0">
            <dt className="text-muted-foreground">Location</dt>
            <dd className="mt-1">
              <Button variant="outline" size="sm" onClick={() => setDialog("location")}>
                <MapPin />
                View Location
              </Button>
            </dd>
          </div>
        )}
      </dl>

      {/* On phones, one line keeps the masterlist close to the top on distribution day. */}
      <p className="text-sm sm:hidden">
        <span className="font-semibold">
          {program.claimed} of {program.listed} claimed
        </span>
        , {unclaimed} left
      </p>
      <div className="hidden gap-4 sm:grid sm:grid-cols-3">
        <StatCard label="Listed" value={program.listed} description={LISTED_DESCRIPTIONS[program.givenTo]} icon={Users} />
        <StatCard
          label="Claimed"
          value={program.claimed}
          description="Received the ayuda"
          icon={CircleCheck}
          iconClassName="bg-emerald-500/10 text-emerald-600"
        />
        <StatCard
          label="Unclaimed"
          value={unclaimed}
          description="Not received yet"
          icon={Hourglass}
          iconClassName="bg-amber-500/10 text-amber-600"
        />
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Masterlist</h2>
          {isOpenProgram(program.status) && (
            <div className="flex flex-wrap gap-2">
              {isDraft && program.listed + program.removed > 0 && (
                <Button variant="outline" onClick={() => setDialog("clear")}>
                  <Trash2 />
                  Clear
                </Button>
              )}
              <Button variant={isDraft ? "default" : "outline"} onClick={() => setDialog("rbim")}>
                <Users />
                Add from the RBIM
              </Button>
            </div>
          )}
        </div>
        <BeneficiariesTable program={program} />
      </section>

      {program.location && (
        <Dialog {...dialogProps("location")}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{program.venue || "Distribution Location"}</DialogTitle>
              <DialogDescription>{program.location.address || "Address unavailable"}</DialogDescription>
            </DialogHeader>
            <MapView location={program.location} className="h-96" />
          </DialogContent>
        </Dialog>
      )}
      <AddFromRbimDialog program={program} {...dialogProps("rbim")} />
      <ConfirmDialog
        {...dialogProps("clear")}
        title="Clear the masterlist?"
        description={`This deletes ${formatRecipientCount(program.givenTo, program.listed + program.removed)} from it, including those marked as removed. The program stays, and you can add from the RBIM again.`}
        confirmLabel="Clear Masterlist"
        destructive
        isPending={isPending}
        onConfirm={() => run(() => clearAyudaMasterlist(program.id), "Masterlist cleared.")}
      />
      <EditAyudaProgramDialog program={program} {...dialogProps("edit")} />
      <ConfirmDialog
        {...dialogProps("publish")}
        title="Publish this program?"
        description={`${formatRecipientCount(program.givenTo, program.listed)} on the masterlist will get a stub number, and those with a portal account are notified. A published program can't be deleted, only cancelled.`}
        confirmLabel="Publish"
        isPending={isPending}
        onConfirm={() => run(() => publishAyudaProgram(program.id), "Program published.")}
      />
      <ConfirmDialog
        {...dialogProps("remind")}
        title="Remind unclaimed beneficiaries?"
        description="Those with a portal account are notified of the claim deadline. For the rest, copy their mobile numbers and text them."
        confirmLabel="Send Reminder"
        isPending={isPending}
        onConfirm={() => run(() => remindUnclaimedAyuda(program.id), "Reminder sent.")}
      />
      <ConfirmDialog
        {...dialogProps("complete")}
        title="Complete this program?"
        description={`${unclaimed} unclaimed. After this, no more ayuda can be released and the masterlist can't change.`}
        confirmLabel="Complete"
        isPending={isPending}
        onConfirm={() => run(() => completeAyudaProgram(program.id), "Program completed.")}
      />
      <ReasonDialog
        {...dialogProps("cancel")}
        title="Cancel Program"
        description="Beneficiaries who haven't claimed are notified and can see the reason. This can't be undone."
        placeholder="e.g. The delivery was delayed by the typhoon"
        submitLabel="Cancel Program"
        destructive
        onSubmit={(reason) => run(() => cancelAyudaProgram(program.id, reason), "Program cancelled.")}
      />
      <ConfirmDialog
        {...dialogProps("delete")}
        title="Delete this draft?"
        description="This deletes the program and its masterlist. It can't be undone."
        confirmLabel="Delete"
        destructive
        isPending={isPending}
        onConfirm={async () => {
          const isDeleted = await run(() => deleteAyudaProgram(program.id), "Draft deleted.");
          if (isDeleted) router.push("/portal/ayuda-distribution");
          return isDeleted;
        }}
      />
      {isSuperAdmin && (
        <RecordAuditLogsDialog entityType="ayuda-program" entityId={program.id} {...dialogProps("audit")} />
      )}
    </div>
  );
}
