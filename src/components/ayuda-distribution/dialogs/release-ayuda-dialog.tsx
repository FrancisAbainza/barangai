"use client";

import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Loader2 } from "lucide-react";
import { releaseAyuda } from "@/actions/ayuda";
import FileUploadField from "@/components/file-upload-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { AyudaBeneficiary, AyudaMember, AyudaProgram } from "@/db/schema";
import { useAyudaMutation } from "@/hooks/use-ayuda-mutation";
import { formatBeneficiaryName, formatDay, formatRecipientName, formatStubNumber, getAge } from "@/lib/pages/ayuda";
import { deleteRemovedFiles, uploadAddedFiles } from "@/lib/storage";
import { toDateValue } from "@/lib/utils";
import { AYUDA_VERIFICATION_METHODS, ayudaReleaseSchema, type AyudaReleaseValues } from "@/schemas/ayuda-schema";

interface ReleaseAyudaDialogProps {
  program: AyudaProgram;
  beneficiary: AyudaBeneficiary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ReleaseAyudaDialog({ program, beneficiary, open, onOpenChange }: ReleaseAyudaDialogProps) {
  const isPastDeadline = !!program.claimDeadline && program.claimDeadline < toDateValue(new Date());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Release Ayuda</DialogTitle>
          <DialogDescription>
            Take the stub, check their identity and have them sign the logbook first.
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border bg-muted/40 p-3 text-sm">
          <p className="text-base font-semibold">{formatRecipientName(program.givenTo, beneficiary)}</p>
          <p className="text-muted-foreground">{beneficiary.address}</p>
          <p className="mt-2">
            Stub{" "}
            <span className="font-semibold tabular-nums">
              {beneficiary.stubNumber === null ? "—" : formatStubNumber(program.id, beneficiary.stubNumber)}
            </span>
          </p>
          <p>{program.assistance}</p>
        </div>
        {isPastDeadline && (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-sm">
            The claim deadline was {formatDay(program.claimDeadline!)}.
          </p>
        )}
        <ReleaseForm program={program} beneficiary={beneficiary} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

// The age lets staff see who is a child.
function describeMember({ name, relationship, dateOfBirth }: AyudaMember) {
  const details = [relationship, dateOfBirth && `age ${getAge(dateOfBirth, toDateValue(new Date()))}`].filter(Boolean);
  return details.length > 0 ? `${name} (${details.join(", ")})` : name;
}

function ReleaseForm({
  program,
  beneficiary,
  onClose,
}: Pick<ReleaseAyudaDialogProps, "program" | "beneficiary"> & { onClose: () => void }) {
  const { run } = useAyudaMutation();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AyudaReleaseValues>({
    resolver: zodResolver(ayudaReleaseSchema),
    defaultValues: {
      verificationMethod: "Valid ID",
      verificationNote: "",
      claimant: "listed",
      representativeName: "",
      representativeReason: "",
      approvedBy: "",
      authorizationDocuments: [],
    },
  });
  const [claimant, verificationMethod] = useWatch({
    control,
    name: ["claimant", "verificationMethod"],
  });
  const byRepresentative = claimant === "representative";

  async function release(values: AyudaReleaseValues) {
    const isSaved = await run(async () => {
      const documents = values.claimant === "representative"
        ? await uploadAddedFiles(values.authorizationDocuments, "ayuda/authorizations")
        : [];
      const result = await releaseAyuda(beneficiary.id, {
        ...values,
        stubNumber: beneficiary.stubNumber,
        authorizationDocuments: documents,
      });
      if (result?.error) await deleteRemovedFiles(documents, []);
      return result;
    }, `Released to ${program.givenTo === "Person" ? "" : "the "}${formatRecipientName(program.givenTo, beneficiary)}.`);
    if (isSaved) onClose();
  }

  return (
    <form onSubmit={handleSubmit(release)}>
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <Controller
          name="claimant"
          control={control}
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor="ayuda-claimant">Claimed by</FieldLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="ayuda-claimant">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="listed">{formatBeneficiaryName(beneficiary)}</SelectItem>
                  {beneficiary.members.map((member, index) => (
                    <SelectItem key={index} value={String(index)}>
                      {describeMember(member)}
                    </SelectItem>
                  ))}
                  <SelectItem value="representative">Someone else (representative)</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          )}
        />

        <Controller
          name="verificationMethod"
          control={control}
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor="ayuda-verification">
                {byRepresentative ? "Representative verified by" : "Identity verified by"}
              </FieldLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="ayuda-verification">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {AYUDA_VERIFICATION_METHODS.map((method) => (
                    <SelectItem key={method} value={method}>
                      {method}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        />

        {verificationMethod !== "Valid ID" && (
          <Field data-invalid={!!errors.verificationNote}>
            <FieldLabel htmlFor="ayuda-verification-note">
              {verificationMethod === "Other proof" ? "Proof Shown" : "Note (optional)"}
            </FieldLabel>
            <Input
              {...register("verificationNote")}
              id="ayuda-verification-note"
              placeholder={verificationMethod === "Other proof" ? "e.g. Birth certificate" : "e.g. Known to Kagawad Reyes"}
              aria-invalid={!!errors.verificationNote}
            />
            <FieldError errors={[errors.verificationNote]} />
          </Field>
        )}

        {byRepresentative && (
          <div className="space-y-4 rounded-lg border p-3">
            <Field data-invalid={!!errors.representativeName}>
              <FieldLabel htmlFor="ayuda-representative-name">Representative&apos;s Full Name</FieldLabel>
              <Input
                {...register("representativeName")}
                id="ayuda-representative-name"
                aria-invalid={!!errors.representativeName}
              />
              <FieldError errors={[errors.representativeName]} />
            </Field>
            <Field data-invalid={!!errors.representativeReason}>
              <FieldLabel htmlFor="ayuda-representative-reason">Reason</FieldLabel>
              <Textarea
                {...register("representativeReason")}
                id="ayuda-representative-reason"
                placeholder="e.g. The beneficiary is sick"
                aria-invalid={!!errors.representativeReason}
              />
              <FieldError errors={[errors.representativeReason]} />
            </Field>
            <Field data-invalid={!!errors.approvedBy}>
              <FieldLabel htmlFor="ayuda-approved-by">Approved By</FieldLabel>
              <Input
                {...register("approvedBy")}
                id="ayuda-approved-by"
                placeholder="Name and position"
                aria-invalid={!!errors.approvedBy}
              />
              <FieldError errors={[errors.approvedBy]} />
            </Field>
            <Controller
              name="authorizationDocuments"
              control={control}
              render={({ field, fieldState }) => (
                <FileUploadField
                  label="Authorization Documents"
                  description="e.g. authorization letter and both IDs. Only admins can open these."
                  files={field.value}
                  onFilesChange={field.onChange}
                  error={fieldState.error}
                  maxFiles={3}
                />
              )}
            />
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">
            {isSubmitting ? <Loader2 className="animate-spin" /> : <Check />}
            {isSubmitting ? "Saving" : "Mark as Claimed"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
