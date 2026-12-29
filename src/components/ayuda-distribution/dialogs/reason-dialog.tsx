"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type z from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { ayudaReasonSchema } from "@/schemas/ayuda-schema";

interface ReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  placeholder: string;
  submitLabel: string;
  destructive?: boolean;
  // Resolves to whether it was saved, which closes the dialog.
  onSubmit: (reason: string) => Promise<boolean>;
}

// Confirms an action that needs a reason for the audit log.
export default function ReasonDialog({ open, onOpenChange, title, description, ...form }: ReasonDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ReasonForm {...form} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ReasonForm({
  placeholder,
  submitLabel,
  destructive,
  onSubmit,
  onClose,
}: Pick<ReasonDialogProps, "placeholder" | "submitLabel" | "destructive" | "onSubmit"> & { onClose: () => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof ayudaReasonSchema>>({
    resolver: zodResolver(ayudaReasonSchema),
    defaultValues: { reason: "" },
  });

  return (
    <form
      onSubmit={handleSubmit(async ({ reason }) => {
        if (await onSubmit(reason)) onClose();
      })}
    >
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <Field data-invalid={!!errors.reason}>
          <FieldLabel htmlFor="ayuda-reason">Reason</FieldLabel>
          <Textarea
            {...register("reason")}
            id="ayuda-reason"
            placeholder={placeholder}
            aria-invalid={!!errors.reason}
          />
          <FieldError errors={[errors.reason]} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Back
          </Button>
          <Button type="submit" variant={destructive ? "destructive" : "default"}>
            {isSubmitting ? "Saving…" : submitLabel}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
