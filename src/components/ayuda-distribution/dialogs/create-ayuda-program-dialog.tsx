"use client";

import { useRouter } from "next/navigation";
import { HandHeart } from "lucide-react";
import { createAyudaProgram } from "@/actions/ayuda";
import AyudaProgramForm from "@/components/ayuda-distribution/forms/ayuda-program-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAyudaMutation } from "@/hooks/use-ayuda-mutation";
import { useDialogParam, useDialogPrefill } from "@/hooks/use-dialog-param";
import type { AyudaProgramFormValues } from "@/schemas/ayuda-schema";

export default function CreateAyudaProgramDialog() {
  const [open, setOpen] = useDialogParam("create-ayuda-program");
  const prefill = useDialogPrefill("create-ayuda-program");
  const router = useRouter();
  const { run } = useAyudaMutation();

  async function create(data: AyudaProgramFormValues) {
    let id: number | undefined;
    const isSaved = await run(async () => {
      const result = await createAyudaProgram(data);
      if ("id" in result) id = result.id;
      return result;
    }, "Draft created. Add its beneficiaries next.");
    if (isSaved) router.push(`/portal/ayuda-distribution/${id}`);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="shrink-0 bg-white text-primary-deep hover:bg-white/90">
          <HandHeart />
          New Program
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New Ayuda Program</DialogTitle>
          <DialogDescription>It stays a draft that only admins can see until you publish it.</DialogDescription>
        </DialogHeader>
        <AyudaProgramForm
          defaultValues={prefill as Partial<AyudaProgramFormValues>}
          submitLabel="Create Draft"
          onSubmit={create}
          onCancel={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
