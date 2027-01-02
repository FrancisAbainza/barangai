"use client";

import { encodeCourtReservation } from "@/actions/court-reservations";
import type { RbimResident } from "@/actions/walk-ins";
import CourtReservationForm from "@/components/court-reservation/forms/court-reservation-form";
import EncodeWalkInDialog from "@/components/walk-in/encode-walk-in-dialog";
import { useEncodeWalkIn } from "@/hooks/use-encode-walk-in";
import { parseTimeInput } from "@/lib/pages/court-reservations";
import { DEFAULT_WALK_IN_PAYMENT, type WalkInStatus } from "@/schemas/walk-in-schema";

export default function EncodeCourtReservationDialog() {
  return (
    <EncodeWalkInDialog type="court-reservation" dialog="encode-walk-in-reservation" title="Encode a Court Reservation">
      {(props) => <EncodeForm {...props} />}
    </EncodeWalkInDialog>
  );
}

interface EncodeFormProps {
  resident: RbimResident;
  status: WalkInStatus<"court-reservation">;
  onClose: () => void;
}

function EncodeForm({ resident, status, onClose }: EncodeFormProps) {
  const encode = useEncodeWalkIn({
    type: "court-reservation",
    status,
    queryKeys: ["court-reservations", "court-reservation-taken-ranges"],
    onSaved: onClose,
  });

  return (
    <CourtReservationForm
      isWalkIn
      defaultValues={{ walkInPayment: DEFAULT_WALK_IN_PAYMENT }}
      onSubmit={(data) =>
        encode({
          files: [
            {
              // A receipt added before switching to cash isn't used.
              items: data.walkInPayment?.method === "GCash" ? data.gcashPayment : [],
              prefix: "court-reservations/gcash-payments",
            },
          ],
          save: ([gcashPayment]) =>
            encodeCourtReservation(resident.key, {
              date: data.date,
              purpose: data.purpose,
              // The schema already validated the "HH:MM" format.
              startTime: parseTimeInput(data.startTime)!,
              durationHours: data.durationHours,
              gcashPayment,
              walkInPayment: data.walkInPayment,
            }, status),
        })
      }
      onCancel={onClose}
    />
  );
}
