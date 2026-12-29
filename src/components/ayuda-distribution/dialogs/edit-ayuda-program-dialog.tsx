"use client";

import { updateAyudaProgram, type AyudaProgramWithCounts } from "@/actions/ayuda";
import AyudaProgramForm from "@/components/ayuda-distribution/forms/ayuda-program-form";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAyudaMutation } from "@/hooks/use-ayuda-mutation";
import type { AyudaProgramFormValues } from "@/schemas/ayuda-schema";

interface EditAyudaProgramDialogProps {
  program: AyudaProgramWithCounts;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function EditAyudaProgramDialog({ program, open, onOpenChange }: EditAyudaProgramDialogProps) {
  const { run } = useAyudaMutation();

  async function save(data: AyudaProgramFormValues) {
    if (await run(() => updateAyudaProgram(program.id, data), "Program updated.")) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Program</DialogTitle>
          {program.status === "Scheduled" && (
            <DialogDescription>
              If you change the schedule, beneficiaries who haven&apos;t claimed are notified.
            </DialogDescription>
          )}
        </DialogHeader>
        <AyudaProgramForm
          defaultValues={{
            name: program.name,
            assistance: program.assistance,
            description: program.description,
            givenTo: program.givenTo,
            distributionDate: program.distributionDate ?? "",
            startTime: program.startTime ?? "",
            endTime: program.endTime ?? "",
            venue: program.venue ?? "",
            location: program.location,
            claimDeadline: program.claimDeadline ?? "",
          }}
          isGivenToLocked={program.listed + program.removed > 0}
          submitLabel="Save Changes"
          onSubmit={save}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
