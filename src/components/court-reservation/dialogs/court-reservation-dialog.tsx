"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { CourtReservationFormValues } from "@/schemas/court-reservation-schema";
import { createCourtReservation } from "@/actions/court-reservations";
import { uploadFile } from "@/lib/storage";
import { parseTimeInput } from "@/lib/pages/court-reservations";
import { useDialogPrefill } from "@/hooks/use-dialog-param";
import CourtReservationForm from "../forms/court-reservation-form";

interface CourtReservationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function CourtReservationDialog({
  open,
  onOpenChange,
}: CourtReservationDialogProps) {
  const queryClient = useQueryClient();
  const prefill = useDialogPrefill("court-reservation");

  const { mutateAsync: submitReservation } = useMutation({
    mutationFn: async (data: CourtReservationFormValues) => {
      const gcashPayment = await Promise.all(
        data.gcashPayment.map(async (item) => {
          if (!item.file) return item;
          const key = await uploadFile(item.file, "court-reservations/gcash-payments");
          return { ...item, key, file: undefined };
        })
      );

      const result = await createCourtReservation({
        date: data.date,
        purpose: data.purpose,
        // The schema already validated the "HH:MM" format.
        startTime: parseTimeInput(data.startTime)!,
        durationHours: data.durationHours,
        gcashPayment,
      });
      if (result?.error) throw new Error(result.error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["court-reservations"] });
      queryClient.invalidateQueries({ queryKey: ["court-reservation-taken-ranges"] });
      toast.success("Reservation submitted successfully.");
      onOpenChange(false);
    },
    onError: (error) => {
      // Someone else may have just taken the time.
      queryClient.invalidateQueries({ queryKey: ["court-reservation-taken-ranges"] });
      toast.error(
        error instanceof Error ? error.message : "Failed to submit reservation. Please try again."
      );
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Reserve the Court</DialogTitle>
        </DialogHeader>

        <CourtReservationForm
          defaultValues={prefill as Partial<CourtReservationFormValues>}
          onSubmit={async (data) => {
            // onError already shows it, and an uncaught error opens Next.js's error screen in development.
            await submitReservation(data).catch(() => {});
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
