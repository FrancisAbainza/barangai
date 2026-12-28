"use client";

import { useState, type ReactNode } from "react";
import { ListChecks, Loader2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

// What each kind of submission's Set Status tab takes.
export interface SetStatusProps {
  onSaved: () => void;
  // Adds a button for going on with another submission instead.
  onSkip?: () => void;
  isSkipping?: boolean;
}

interface SetStatusTabProps extends Omit<SetStatusProps, "onSaved"> {
  // e.g. "Set this request to"
  label: string;
  // The first one is selected at first. `content` is its form, with the skip button beside its
  // submit button.
  options: { status: string; content: (skipButton: ReactNode) => ReactNode }[];
  isSaving: boolean;
}

// The Set Status tab of a submission's Submission Info dialog.
export default function SetStatusTab({ label, options, isSaving, onSkip, isSkipping }: SetStatusTabProps) {
  const [status, setStatus] = useState(options[0].status);

  const skipButton = onSkip && (
    <Button type="button" variant="outline" onClick={onSkip} disabled={isSaving || isSkipping}>
      {isSkipping && <Loader2 className="animate-spin" />}
      Skip for now
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <FieldSet>
        <FieldLegend variant="label">{label}</FieldLegend>
        <RadioGroup value={status} onValueChange={setStatus} disabled={isSaving} className="sm:flex sm:gap-6">
          {options.map((option) => (
            <Label key={option.status} className="font-normal">
              <RadioGroupItem value={option.status} />
              {option.status}
            </Label>
          ))}
        </RadioGroup>
      </FieldSet>

      {/* The forms stay mounted, so switching between the choices keeps what was typed. */}
      {options.map((option) => (
        <div key={option.status} hidden={option.status !== status}>
          {option.content(skipButton)}
        </div>
      ))}
    </div>
  );
}

// For a status that asks for nothing else.
export function StatusConfirmation({
  description,
  submitLabel,
  icon: Icon = ListChecks,
  onSubmit,
  isSaving,
  secondaryButton,
}: {
  description: string;
  submitLabel: string;
  icon?: LucideIcon;
  onSubmit: () => void;
  isSaving: boolean;
  secondaryButton?: ReactNode;
}) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{description}</p>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {secondaryButton}
        <Button onClick={onSubmit} disabled={isSaving}>
          {isSaving ? <Loader2 className="animate-spin" /> : <Icon />}
          {isSaving ? "Saving" : submitLabel}
        </Button>
      </div>
    </div>
  );
}
