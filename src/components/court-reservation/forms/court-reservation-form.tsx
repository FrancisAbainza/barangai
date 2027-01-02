"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import {
  getCourtReservationFormSchema,
  CourtReservationFormValues,
} from "@/schemas/court-reservation-schema";
import { DEFAULT_GCASH_ACCOUNT_NAME, DEFAULT_GCASH_NUMBER } from "@/lib/barangay-data";
import {
  COURT_DAY_HOURS,
  COURT_NIGHT_HOURS,
  COURT_CLOSE,
  COURT_OPERATING_HOURS,
  COURT_OPEN_START,
  DEFAULT_COURT_DAY_RATE,
  DEFAULT_COURT_NIGHT_RATE,
  formatCourtTime,
  FRIDAY_COURT_MESSAGE,
  formatFee,
  formatTimeRange,
  getCourtHourCharges,
  getCourtReservationMaxDate,
  getCourtReservationTodayDate,
  getFirstOpenTime,
  maxDurationHours,
  parseTimeInput,
  rangesOverlap,
} from "@/lib/pages/court-reservations";
import { cn } from "@/lib/utils";
import { isAdminRole } from "@/lib/roles";
import { getTakenTimeRanges } from "@/actions/court-reservations";
import { getBarangaySettings } from "@/actions/settings";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Send } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import CourtAvailabilityGraph from "@/components/court-reservation/dialogs/court-availability-graph";
import FileUploadField from "@/components/file-upload-field";
import WalkInPaymentFields from "@/components/walk-in/walk-in-payment-fields";
import ReceiptReadingNotice from "@/components/receipt-reading-notice";
import { useReceiptReading } from "@/hooks/use-receipt-reading";
import DatePicker from "@/components/date-picker";
import TimePicker from "@/components/time-picker";
import { parseDateValue } from "@/lib/utils";

interface CourtReservationFormProps {
  // For an admin encoding a resident who came in person, who pays like other residents.
  isWalkIn?: boolean;
  // The reservation being edited, so its own time doesn't count as taken.
  reservationId?: number;
  // What the reservation being edited already costs. The same hours keep it, even if the rates changed.
  savedAmount?: number;
  defaultValues?: Partial<CourtReservationFormValues>;
  onSubmit: (data: CourtReservationFormValues) => Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
}

const baseDefaults: CourtReservationFormValues = {
  date: "",
  purpose: "",
  startTime: "",
  durationHours: 1,
  gcashPayment: [],
};

export default function CourtReservationForm({
  isWalkIn = false,
  reservationId,
  savedAmount,
  defaultValues,
  onSubmit,
  onCancel,
  submitLabel = "Reserve Court",
}: CourtReservationFormProps) {
  const { user } = useUser();
  const isAdmin = isAdminRole(user?.publicMetadata?.role as string | undefined);
  const isFree = isAdmin && !isWalkIn;
  const [today] = useState(() => parseDateValue(getCourtReservationTodayDate()));
  const [maximumDate] = useState(() => parseDateValue(getCourtReservationMaxDate()));

  const {
    register,
    control,
    watch,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CourtReservationFormValues>({
 
    resolver: zodResolver(getCourtReservationFormSchema(isAdmin, isWalkIn)),
    defaultValues: { ...baseDefaults, ...defaultValues },
  });

  const date = watch("date");
  const startTimeInput = watch("startTime");
  const durationHours = watch("durationHours");
  const startTime = parseTimeInput(startTimeInput);

  const {
    data: takenRanges = [],
    isLoading: isAvailabilityLoading,
    isSuccess: isAvailabilityLoaded,
  } = useQuery({
    queryKey: ["court-reservation-taken-ranges", date, reservationId],
    queryFn: () => getTakenTimeRanges(date, reservationId),
    enabled: !!date,
  });

  const { data: settings } = useQuery({
    queryKey: ["barangay-settings"],
    queryFn: () => getBarangaySettings(),
  });
  const gcashNumber = settings?.gcashNumber ?? DEFAULT_GCASH_NUMBER;
  const gcashAccountName = settings?.gcashAccountName ?? DEFAULT_GCASH_ACCOUNT_NAME;
  const dayRate = settings?.courtDayRate ?? DEFAULT_COURT_DAY_RATE;
  const nightRate = settings?.courtNightRate ?? DEFAULT_COURT_NIGHT_RATE;

  const durationOptions = Array.from(
    { length: startTime === null ? 14 : maxDurationHours(startTime) },
    (_, i) => i + 1
  );
  const selectedRange =
    startTime !== null && startTime >= COURT_OPEN_START && startTime + durationHours * 60 <= COURT_CLOSE
      ? { start: startTime, end: startTime + durationHours * 60 }
      : null;
  const charges = selectedRange
    ? getCourtHourCharges(selectedRange.start, durationHours, dayRate, nightRate)
    : [];
  const currentAmount = charges.reduce((sum, charge) => sum + charge.rate, 0);
  const keepsSavedAmount =
    savedAmount !== undefined &&
    startTimeInput === defaultValues?.startTime &&
    durationHours === defaultValues?.durationHours;
  const totalAmount = keepsSavedAmount ? savedAmount : currentAmount;
  const receipt = useReceiptReading(
    { amountDue: totalAmount, gcashNumber, gcashAccountName },
    reservationId ? { type: "court-reservation", id: reservationId } : undefined
  );
  const needsReceipt = !isWalkIn || watch("walkInPayment")?.method === "GCash";
  const conflict = selectedRange
    ? takenRanges.find((taken) => rangesOverlap(selectedRange, taken))
    : undefined;

  async function submit(values: CourtReservationFormValues) {
    if (conflict) {
      setError("startTime", {
        message: `This overlaps an existing reservation (${formatTimeRange(conflict)}).`,
      });
      return;
    }
    if (needsReceipt && receipt.error) return;
    await onSubmit(values);
  }

  return (
    <form onSubmit={handleSubmit(submit)}>
      <fieldset disabled={isSubmitting} className="space-y-4">
        <Controller
          name="date"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="date">Date</FieldLabel>
              <DatePicker
                id="date"
                value={field.value}
                onChange={field.onChange}
                required
                disabledDays={[
                  { before: today },
                  { after: maximumDate },
                  { dayOfWeek: [5] },
                ]}
                startMonth={today}
                endMonth={maximumDate}
                aria-invalid={fieldState.invalid}
              />
              <FieldDescription>{FRIDAY_COURT_MESSAGE}</FieldDescription>
              <FieldError errors={[fieldState.error]} />

              {!date && <p className="text-xs text-muted-foreground">Pick a date to see the court&apos;s availability.</p>}
              {isAvailabilityLoading && <Skeleton className="h-16 w-full" />}
              {isAvailabilityLoaded && (
                <div className="space-y-1">
                  <CourtAvailabilityGraph bookedRanges={takenRanges} firstOpenTime={getFirstOpenTime(date)} />
                  <p className="text-xs text-muted-foreground">
                    {takenRanges.length > 0
                      ? `Already booked on this date: ${takenRanges.map(formatTimeRange).join(", ")}`
                      : "No bookings yet on this date."}
                  </p>
                </div>
              )}
            </Field>
          )}
        />

        <Field data-invalid={!!errors.purpose}>
          <FieldLabel htmlFor="purpose">Purpose</FieldLabel>
          <Input
            {...register("purpose")}
            id="purpose"
            placeholder="e.g. Basketball practice, Barangay event"
            aria-invalid={!!errors.purpose}
          />
          <FieldError errors={[errors.purpose]} />
        </Field>

        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <Controller
              name="startTime"
              control={control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || !!conflict}>
                  <FieldLabel htmlFor="startTime">Start Time</FieldLabel>
                  <TimePicker
                    id="startTime"
                    value={field.value}
                    onChange={field.onChange}
                    minTime="08:00"
                    maxTime="21:00"
                    aria-invalid={fieldState.invalid || !!conflict}
                  />
                </Field>
              )}
            />

            <Controller
              name="durationHours"
              control={control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="durationHours">Duration</FieldLabel>
                  <Select
                    value={String(field.value)}
                    onValueChange={(value) => field.onChange(Number(value))}
                  >
                    <SelectTrigger
                      id="durationHours"
                      className="w-full"
                      aria-invalid={fieldState.invalid}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {durationOptions.map((hours) => (
                        <SelectItem key={hours} value={String(hours)}>
                          {hours} {hours === 1 ? "hour" : "hours"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />
          </div>

          <FieldError errors={[errors.startTime, errors.durationHours]} />
          
          <FieldDescription>
            <span className="block">Court hours: {COURT_OPERATING_HOURS}</span>
            {!isFree && (
              <>
                <span className="block">
                  Day rate ({COURT_DAY_HOURS}): {formatFee(dayRate)}/hour
                </span>
                <span className="block">
                  Night rate ({COURT_NIGHT_HOURS}): {formatFee(nightRate)}/hour
                </span>
              </>
            )}
          </FieldDescription>
          
          {selectedRange && (
            <p className="text-sm">
              Ends at <span className="font-medium">{formatCourtTime(selectedRange.end)}</span>
            </p>
          )}

          {conflict && !errors.startTime && (
            <p role="alert" className="text-sm text-destructive">
              This overlaps an existing reservation ({formatTimeRange(conflict)}).
            </p>
          )}
          
        </div>

        {/* Admins reserve the court for free, so they see no charges or payment upload. */}
        {!isFree && (
          <>
            {/* At other rates than the saved amount's, the hourly charges wouldn't add up to it. */}
            {charges.length > 0 && totalAmount === currentAmount && (
              <ul className="space-y-1 rounded-lg border p-3 text-xs">
                {charges.map((charge) => (
                  <li key={charge.start} className="flex items-center justify-between gap-2">
                    <span>{formatTimeRange(charge)}</span>
                    <span className={cn("text-muted-foreground", !charge.isDayRate && "font-medium")}>
                      {charge.isDayRate ? "Day" : "Night"} rate &middot; {formatFee(charge.rate)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-4 py-3">
              <span className="text-sm font-medium">Total Amount Due</span>
              <span className="text-lg font-semibold">{formatFee(totalAmount)}</span>
            </div>

            {isWalkIn && (
              <Controller
                name="walkInPayment"
                control={control}
                render={({ field, fieldState }) => (
                  <WalkInPaymentFields
                    value={field.value}
                    onChange={field.onChange}
                    methods={["Cash", "GCash"]}
                    error={fieldState.error}
                  />
                )}
              />
            )}

            {needsReceipt && (
              <>
                <Controller
                  name="gcashPayment"
                  control={control}
                  render={({ field, fieldState }) => (
                    <FileUploadField
                      label="GCash Payment"
                      description={
                        <>Send {formatFee(totalAmount)} to GCash {gcashNumber} ({gcashAccountName}), then upload a screenshot of the whole receipt.</>
                      }
                      files={field.value}
                      onFilesChange={(files) => {
                        field.onChange(files);
                        receipt.readAddedReceipt(files);
                      }}
                      error={receipt.error ?? fieldState.error}
                      maxFiles={1}
                      accept={["images"]}
                    />
                  )}
                />
                <ReceiptReadingNotice receipt={receipt} />
              </>
            )}
          </>
        )}

        <div className="flex justify-end gap-2">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" className="gap-2">
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {submitLabel === "Reserve Court" ? "Submitting" : "Saving"}
              </>
            ) : (
              <>
                <Send className="size-4" />
                {submitLabel}
              </>
            )}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
