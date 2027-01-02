"use client";

import { useState, type ReactNode } from "react";
import { UserRoundPlus } from "lucide-react";
import type { RbimResident } from "@/actions/walk-ins";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import ResidentPicker from "@/components/walk-in/resident-picker";
import WalkInStatusFields from "@/components/walk-in/walk-in-status-fields";
import type { PortalDialogTargetId } from "@/features/assistant/portal-dialogs";
import { useDialogParam } from "@/hooks/use-dialog-param";
import { DEFAULT_WALK_IN_STATUSES, type WalkInStatus, type WalkInType } from "@/schemas/walk-in-schema";

interface EncodeWalkInDialogProps<T extends WalkInType> {
  type: T;
  dialog: PortalDialogTargetId;
  title: string;
  // Shown above the resident search.
  pickerFields?: ReactNode;
  children: (props: { resident: RbimResident; status: WalkInStatus<T>; onClose: () => void }) => ReactNode;
}

// The Encode Walk-in button of an admin page. It asks for the resident first, then shows the form.
export default function EncodeWalkInDialog<T extends WalkInType>({
  type,
  dialog,
  title,
  pickerFields,
  children,
}: EncodeWalkInDialogProps<T>) {
  const defaultStatus: WalkInStatus<T> = { status: DEFAULT_WALK_IN_STATUSES[type], message: "" };
  const [open, setOpen] = useDialogParam(dialog);
  const [resident, setResident] = useState<RbimResident | null>(null);
  const [status, setStatus] = useState(defaultStatus);

  function handleOpenChange(nextOpen: boolean) {
    setResident(null);
    setStatus(defaultStatus);
    setOpen(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="shrink-0">
          <UserRoundPlus />
          Encode Walk-in
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>For a resident who came to the barangay hall in person.</DialogDescription>
        </DialogHeader>

        {!resident ? (
          <div className="min-w-0 space-y-4">
            {pickerFields}
            <ResidentPicker onSelect={setResident} />
          </div>
        ) : (
          <div className="min-w-0 space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3">
              <div className="min-w-0 text-sm">
                <p className="font-semibold">{resident.name}</p>
                <p className="text-xs text-muted-foreground">{resident.address}</p>
                <p className="text-xs text-muted-foreground">
                  {resident.hasAccount
                    ? "This will also appear in their portal account."
                    : "They have no verified account, so they won't get notifications."}
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setResident(null)}>
                Change
              </Button>
            </div>
            <WalkInStatusFields type={type} value={status} onChange={setStatus} />
            {children({ resident, status, onClose: () => handleOpenChange(false) })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
