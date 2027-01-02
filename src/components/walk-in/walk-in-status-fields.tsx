"use client";

import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  WALK_IN_STATUS_MESSAGES,
  WALK_IN_STATUSES,
  type WalkInStatus,
  type WalkInType,
} from "@/schemas/walk-in-schema";

interface WalkInStatusFieldsProps<T extends WalkInType> {
  type: T;
  value: WalkInStatus<T>;
  onChange: (status: WalkInStatus<T>) => void;
}

// The status to encode a walk-in with, for one the barangay already handled.
export default function WalkInStatusFields<T extends WalkInType>({ type, value, onChange }: WalkInStatusFieldsProps<T>) {
  const messageField = WALK_IN_STATUS_MESSAGES[value.status];

  return (
    <>
      <Field>
        <FieldLabel htmlFor="walk-in-status">Status</FieldLabel>
        <Select
          value={value.status}
          onValueChange={(status) => onChange({ ...value, status: status as WalkInStatus<T>["status"] })}
        >
          <SelectTrigger id="walk-in-status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {WALK_IN_STATUSES[type].map((status) => (
              <SelectItem key={status} value={status}>
                {status}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      {messageField && (
        <Field>
          <FieldLabel htmlFor="walk-in-status-message">{messageField.label}</FieldLabel>
          <Textarea
            id="walk-in-status-message"
            value={value.message}
            onChange={(event) => onChange({ ...value, message: event.target.value })}
            placeholder={messageField.placeholder}
          />
        </Field>
      )}
    </>
  );
}
