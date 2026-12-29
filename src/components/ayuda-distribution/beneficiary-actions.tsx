"use client";

import { useState } from "react";
import { Check, Info, MoreHorizontal, RotateCcw, Ticket, Undo2, UserMinus } from "lucide-react";
import {
  reissueAyudaStub,
  removeAyudaBeneficiary,
  restoreAyudaBeneficiary,
  undoAyudaRelease,
  type AyudaBeneficiaryRow,
} from "@/actions/ayuda";
import BeneficiaryDetailsDialog from "@/components/ayuda-distribution/dialogs/beneficiary-details-dialog";
import ReasonDialog from "@/components/ayuda-distribution/dialogs/reason-dialog";
import ReleaseAyudaDialog from "@/components/ayuda-distribution/dialogs/release-ayuda-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AyudaProgram } from "@/db/schema";
import { useAyudaMutation } from "@/hooks/use-ayuda-mutation";
import { formatRecipientName, isOpenProgram } from "@/lib/pages/ayuda";
import { deleteRemovedFiles } from "@/lib/storage";

type OpenDialog = "details" | "release" | "reissue" | "remove" | "undo" | null;

export default function BeneficiaryActions({
  program,
  beneficiary,
}: {
  program: AyudaProgram;
  beneficiary: AyudaBeneficiaryRow;
}) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const { run, isPending } = useAyudaMutation();

  const recipient = formatRecipientName(program.givenTo, beneficiary);
  const name = program.givenTo === "Person" ? recipient : `The ${recipient}`;
  const isOpen = isOpenProgram(program.status);
  const isScheduled = program.status === "Scheduled";
  const isUnclaimed = beneficiary.status === "Unclaimed";
  const dialogProps = (id: OpenDialog) => ({
    open: dialog === id,
    onOpenChange: (open: boolean) => setDialog(open ? id : null),
  });

  return (
    <div className="flex items-center justify-end gap-1">
      {isScheduled && isUnclaimed && (
        <Button size="sm" onClick={() => setDialog("release")}>
          <Check />
          Release
        </Button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm">
            <MoreHorizontal />
            <span className="sr-only">Open actions menu</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto">
          <DropdownMenuItem onSelect={() => setDialog("details")}>
            <Info />
            View details
          </DropdownMenuItem>
          {isScheduled && isUnclaimed && (
            <DropdownMenuItem onSelect={() => setDialog("reissue")}>
              <Ticket />
              Reissue stub
            </DropdownMenuItem>
          )}
          {isScheduled && beneficiary.status === "Claimed" && (
            <DropdownMenuItem onSelect={() => setDialog("undo")}>
              <Undo2 />
              Undo release
            </DropdownMenuItem>
          )}
          {isOpen && beneficiary.status === "Removed" && (
            <DropdownMenuItem
              disabled={isPending}
              onSelect={() => run(() => restoreAyudaBeneficiary(beneficiary.id), `${name} is back on the masterlist.`)}
            >
              <RotateCcw />
              Put back on the list
            </DropdownMenuItem>
          )}
          {isOpen && isUnclaimed && (
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog("remove")}>
              <UserMinus />
              Remove from list
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <BeneficiaryDetailsDialog program={program} beneficiary={beneficiary} {...dialogProps("details")} />
      <ReleaseAyudaDialog program={program} beneficiary={beneficiary} {...dialogProps("release")} />
      <ReasonDialog
        {...dialogProps("reissue")}
        title="Reissue Stub"
        description={`${name} gets a new stub number and the old one is cancelled. Print or write down the new stub for them.`}
        placeholder="e.g. Lost the stub"
        submitLabel="Reissue Stub"
        onSubmit={(reason) => run(() => reissueAyudaStub(beneficiary.id, reason), "New stub issued.")}
      />
      <ReasonDialog
        {...dialogProps("remove")}
        title="Remove from Masterlist"
        description={`${name} won't receive this ayuda. You can still see them under Removed.`}
        placeholder="e.g. Income is above the program's limit"
        submitLabel="Remove"
        destructive
        onSubmit={(reason) => run(() => removeAyudaBeneficiary(beneficiary.id, reason), `${name} was removed.`)}
      />
      <ReasonDialog
        {...dialogProps("undo")}
        title="Undo Release"
        description={`${name} goes back to Unclaimed. Only do this if the release was marked by mistake.`}
        placeholder="e.g. Marked the wrong person"
        submitLabel="Undo Release"
        destructive
        onSubmit={async (reason) => {
          const isSaved = await run(() => undoAyudaRelease(beneficiary.id, reason), `${name} is unclaimed again.`);
          if (isSaved) await deleteRemovedFiles(beneficiary.authorizationDocuments, []);
          return isSaved;
        }}
      />
    </div>
  );
}
