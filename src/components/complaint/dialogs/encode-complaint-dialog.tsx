"use client";

import { encodeComplaint } from "@/actions/complaints";
import type { RbimResident } from "@/actions/walk-ins";
import ComplaintForm from "@/components/complaint/forms/complaint-form";
import EncodeWalkInDialog from "@/components/walk-in/encode-walk-in-dialog";
import { useEncodeWalkIn } from "@/hooks/use-encode-walk-in";
import type { WalkInStatus } from "@/schemas/walk-in-schema";

export default function EncodeComplaintDialog() {
  return (
    <EncodeWalkInDialog type="complaint" dialog="encode-walk-in-complaint" title="Encode a Complaint">
      {(props) => <EncodeForm {...props} />}
    </EncodeWalkInDialog>
  );
}

interface EncodeFormProps {
  resident: RbimResident;
  status: WalkInStatus<"complaint">;
  onClose: () => void;
}

function EncodeForm({ resident, status, onClose }: EncodeFormProps) {
  const encode = useEncodeWalkIn({ type: "complaint", status, queryKeys: ["complaints"], onSaved: onClose });

  return (
    <ComplaintForm
      onSubmit={(data) =>
        encode({
          files: [{ items: data.evidence, prefix: "complaints/evidence" }],
          save: ([evidence]) => encodeComplaint(resident.key, { ...data, evidence }, status),
        })
      }
      onCancel={onClose}
    />
  );
}
