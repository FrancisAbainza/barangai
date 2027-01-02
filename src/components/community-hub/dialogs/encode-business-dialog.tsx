"use client";

import { encodeBusiness } from "@/actions/business";
import type { RbimResident } from "@/actions/walk-ins";
import BusinessForm from "@/components/community-hub/forms/business-form";
import EncodeWalkInDialog from "@/components/walk-in/encode-walk-in-dialog";
import { useEncodeWalkIn } from "@/hooks/use-encode-walk-in";
import type { WalkInStatus } from "@/schemas/walk-in-schema";

export default function EncodeBusinessDialog() {
  return (
    <EncodeWalkInDialog type="business" dialog="encode-walk-in-business" title="Encode a Business">
      {(props) => <EncodeForm {...props} />}
    </EncodeWalkInDialog>
  );
}

interface EncodeFormProps {
  resident: RbimResident;
  status: WalkInStatus<"business">;
  onClose: () => void;
}

function EncodeForm({ resident, status, onClose }: EncodeFormProps) {
  const encode = useEncodeWalkIn({ type: "business", status, queryKeys: ["businesses"], onSaved: onClose });

  return (
    <BusinessForm
      isWalkIn
      onSubmit={(data) =>
        encode({
          files: [
            { items: data.photos, prefix: "community-hub/photos" },
            { items: data.permit, prefix: "community-hub/permits" },
          ],
          save: ([photos, permit]) => encodeBusiness(resident.key, { ...data, photos, permit }, status),
        })
      }
      onCancel={onClose}
    />
  );
}
