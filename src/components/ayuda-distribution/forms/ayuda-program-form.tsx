"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save, X } from "lucide-react";
import DatePicker from "@/components/date-picker";
import MapPicker from "@/components/map-picker";
import TimePicker from "@/components/time-picker";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AYUDA_RECIPIENTS, ayudaProgramFormSchema, type AyudaProgramFormValues } from "@/schemas/ayuda-schema";

const baseDefaults: AyudaProgramFormValues = {
  name: "",
  assistance: "",
  description: "",
  givenTo: "Person",
  distributionDate: "",
  startTime: "",
  endTime: "",
  venue: "",
  location: null,
  claimDeadline: "",
};

const GIVEN_TO_HINTS: Record<AyudaProgramFormValues["givenTo"], string> = {
  Person: "Everyone listed gets their own stub.",
  Household: "Everyone with the same household number in the RBIM shares one stub. Any of them can claim, once.",
  Family: "Everyone with the same family number in the RBIM shares one stub, even if they live in different houses. Any of them can claim, once.",
};

interface AyudaProgramFormProps {
  defaultValues?: Partial<AyudaProgramFormValues>;
  // The masterlist was grouped by it, so it stays once someone is listed.
  isGivenToLocked?: boolean;
  submitLabel: string;
  onSubmit: (data: AyudaProgramFormValues) => Promise<void>;
  onCancel: () => void;
}

export default function AyudaProgramForm({
  defaultValues,
  isGivenToLocked = false,
  submitLabel,
  onSubmit,
  onCancel,
}: AyudaProgramFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AyudaProgramFormValues>({
    resolver: zodResolver(ayudaProgramFormSchema),
    defaultValues: { ...baseDefaults, ...defaultValues },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="ayuda-name">Program Name</FieldLabel>
          <Input
            {...register("name")}
            id="ayuda-name"
            placeholder="e.g. Rice Assistance for Senior Citizens"
            aria-invalid={!!errors.name}
          />
          <FieldError errors={[errors.name]} />
        </Field>

        <Field data-invalid={!!errors.assistance}>
          <FieldLabel htmlFor="ayuda-assistance">Assistance</FieldLabel>
          <FieldDescription>What each stub is for.</FieldDescription>
          <Input
            {...register("assistance")}
            id="ayuda-assistance"
            placeholder="e.g. 5 kg of rice and canned goods"
            aria-invalid={!!errors.assistance}
          />
          <FieldError errors={[errors.assistance]} />
        </Field>

        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="ayuda-description">
            Description <span className="font-normal text-muted-foreground">(optional)</span>
          </FieldLabel>
          <FieldDescription>Beneficiaries can see this.</FieldDescription>
          <Textarea {...register("description")} id="ayuda-description" className="resize-none" />
          <FieldError errors={[errors.description]} />
        </Field>

        <Controller
          name="givenTo"
          control={control}
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor="ayuda-given-to">Given To</FieldLabel>
              <FieldDescription>
                {isGivenToLocked ? "To change this, clear the masterlist first. It can't change after publishing." : GIVEN_TO_HINTS[field.value]}
              </FieldDescription>
              <Select value={field.value} onValueChange={field.onChange} disabled={isGivenToLocked}>
                <SelectTrigger id="ayuda-given-to">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {AYUDA_RECIPIENTS.map((option) => (
                    <SelectItem key={option} value={option}>
                      Each {option.toLowerCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        />

        <div className="space-y-1 border-t pt-4">
          <p className="text-sm font-medium">Schedule</p>
          <p className="text-sm text-muted-foreground">
            You can set this later, but it&apos;s needed before you publish.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            name="distributionDate"
            control={control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid} className="sm:col-span-2">
                <FieldLabel htmlFor="ayuda-date">Distribution Date</FieldLabel>
                <DatePicker
                  id="ayuda-date"
                  value={field.value}
                  onChange={field.onChange}
                  aria-invalid={fieldState.invalid}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            name="startTime"
            control={control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="ayuda-start">Start Time</FieldLabel>
                <TimePicker
                  id="ayuda-start"
                  value={field.value}
                  onChange={field.onChange}
                  aria-invalid={fieldState.invalid}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            name="endTime"
            control={control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="ayuda-end">End Time</FieldLabel>
                <TimePicker
                  id="ayuda-end"
                  value={field.value}
                  onChange={field.onChange}
                  aria-invalid={fieldState.invalid}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        </div>

        <Field data-invalid={!!errors.venue}>
          <FieldLabel htmlFor="ayuda-venue">Venue</FieldLabel>
          <Input
            {...register("venue")}
            id="ayuda-venue"
            placeholder="e.g. Barangay Covered Court"
            aria-invalid={!!errors.venue}
          />
          <FieldError errors={[errors.venue]} />
        </Field>

        <Controller
          name="location"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel>
                Location <span className="font-normal text-muted-foreground">(optional)</span>
              </FieldLabel>
              <FieldDescription>
                Click the map to pin the venue, so beneficiaries can get directions to it. Leave it blank if the ayuda
                is given house to house.
              </FieldDescription>
              <MapPicker value={field.value ?? undefined} onChange={field.onChange} />
              {field.value && (
                <Button type="button" variant="outline" onClick={() => field.onChange(null)}>
                  <X />
                  Remove Location
                </Button>
              )}
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        <Controller
          name="claimDeadline"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="ayuda-deadline">Claim Deadline</FieldLabel>
              <FieldDescription>The last day to claim for those who miss the distribution.</FieldDescription>
              <DatePicker
                id="ayuda-deadline"
                value={field.value}
                onChange={field.onChange}
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit">
            {isSubmitting ? <Loader2 className="animate-spin" /> : <Save />}
            {isSubmitting ? "Saving" : submitLabel}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
