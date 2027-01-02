import type { CourtReservation } from "@/db/schema";
import { createReferenceNumbers } from "@/lib/reference-numbers";
import { getPhilippineTime, parseDateValue } from "@/lib/utils";

export function statusBadgeVariant(status: CourtReservation["status"]) {
  if (status === "Pending") return "warning";
  if (status === "Approved") return "success";
  if (status === "Rejected") return "destructive";
  if (status === "Expired") return "expired";
  if (status === "Refunded") return "info";
  return "outline";
}

export function handlerLabel(status: CourtReservation["status"]) {
  if (status === "Approved") return "Approved by";
  if (status === "Rejected") return "Rejected by";
  if (status === "Refunded") return "Refunded by";
  return "Being processed by";
}

// e.g. 123 → "CR-123"
export const { formatReferenceNumber, referenceNumberSearchPattern } = createReferenceNumbers("CR");

// Reservation times are stored as minutes after midnight. A reservation lasts a whole
// number of hours and is limited to 8:00 AM through 10:00 PM.
export const MINUTES_PER_DAY = 24 * 60;
export const COURT_OPEN_START = 8 * 60;
export const COURT_LAST_START = 21 * 60;
export const COURT_CLOSE = 22 * 60;
export const COURT_OPERATING_HOURS = "8:00 AM - 10:00 PM";
export const COURT_DAY_START = COURT_OPEN_START;
export const COURT_DAY_END = 18 * 60;
export const COURT_DAY_HOURS = "8:00 AM - 6:00 PM";
export const COURT_NIGHT_HOURS = "6:00 PM - 10:00 PM";
export const DEFAULT_COURT_DAY_RATE = 50;
export const DEFAULT_COURT_NIGHT_RATE = 100;
// The size of the `purpose` column.
export const COURT_PURPOSE_MAX_LENGTH = 255;

export function isPastCourtReservationStartTime(date: string, startTime: number): boolean {
  const now = getPhilippineTime();
  return date < now.date || (date === now.date && startTime < now.minutes);
}

export function isReservationOver(
  reservation: Pick<CourtReservation, "date" | "startTime" | "durationHours">
): boolean {
  return isPastCourtReservationStartTime(reservation.date, getReservationRange(reservation).end);
}

type Payment = Pick<CourtReservation, "gcashPayment" | "officialReceiptNumber">;

// By GCash, or in cash at the barangay hall for a walk-in. Admins reserve for free.
export function isPaid({ gcashPayment, officialReceiptNumber }: Payment): boolean {
  return gcashPayment.length > 0 || !!officialReceiptNumber;
}

// Expired before the barangay reviewed it, so the payment has to be returned.
export function isAwaitingRefund(reservation: Pick<CourtReservation, "status" | keyof Payment>): boolean {
  return reservation.status === "Expired" && isPaid(reservation);
}

// Whether an admin can record returning the excess of a GCash overpayment. Only once approved, since a
// Pending one's payment can still change, and the others get a full refund or can reuse the receipt.
export function canRecordExcessRefund(reservation: Pick<CourtReservation, "status" | "gcashPayment">): boolean {
  return reservation.status === "Approved" && reservation.gcashPayment.length > 0;
}

// Whether an admin can set the reservation to `status`. Only the cron job sets Expired. Any paid
// reservation can be refunded, e.g. when the barangay needs the court for an event.
export function canChangeStatus(
  reservation: Pick<CourtReservation, "status" | "date" | "startTime" | "durationHours" | keyof Payment>,
  status: CourtReservation["status"]
): boolean {
  if (status === reservation.status) return false;
  switch (status) {
    case "Pending":
    case "Approved":
      return reservation.status !== "Expired" && !isReservationOver(reservation);
    case "Rejected":
      // The receipt of a rejected reservation can be used again, but a refunded one's can't.
      return reservation.status !== "Refunded";
    case "Refunded":
      return isPaid(reservation);
    case "Expired":
      return false;
  }
}

export const FRIDAY_COURT_MESSAGE =
  "The covered court can't be reserved on Fridays. Friday is Araw ng Kabataan, when the youth can use it freely.";

export function isFridayCourtReservationDate(date: string | Date): boolean {
  if (typeof date === "string" && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = typeof date === "string" ? parseDateValue(date) : date;
  return parsed.getDay() === 5;
}

export function getCourtReservationTodayDate(): string {
  return getPhilippineTime().date;
}

// Today's times that have already passed can't be reserved, so today starts at the next half hour.
export function getFirstOpenTime(date: string): number {
  const now = getPhilippineTime();
  return date === now.date ? Math.max(COURT_OPEN_START, Math.ceil(now.minutes / 30) * 30) : COURT_OPEN_START;
}

export function getCourtReservationMaxDate(): string {
  const [year, month, day] = getCourtReservationTodayDate().split("-").map(Number);
  const targetMonth = month - 1 + 3;
  const targetYear = year + Math.floor(targetMonth / 12);
  const normalizedMonth = targetMonth % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(day, lastDayOfTargetMonth);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${targetYear}-${pad(normalizedMonth + 1)}-${pad(targetDay)}`;
}

export function isBeyondCourtReservationMaxDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  return date > getCourtReservationMaxDate();
}

export function getCourtRateForHour(hour: number, dayRate: number, nightRate: number): number {
  return hour >= COURT_DAY_START / 60 && hour < COURT_DAY_END / 60 ? dayRate : nightRate;
}

export type CourtTimeRange = { start: number; end: number };

export function getReservationRange(reservation: {
  startTime: number;
  durationHours: number;
}): CourtTimeRange {
  return { start: reservation.startTime, end: reservation.startTime + reservation.durationHours * 60 };
}

export function rangesOverlap(a: CourtTimeRange, b: CourtTimeRange): boolean {
  return a.start < b.end && b.start < a.end;
}

export function maxDurationHours(startTime: number): number {
  return Math.floor((COURT_CLOSE - startTime) / 60);
}

export type CourtHourCharge = CourtTimeRange & { isDayRate: boolean; rate: number };

// Bills each hour of the reservation separately, so a 12:10 PM - 3:10 PM booking is three
// day-rate hours while 5:00 PM - 7:00 PM is one day hour plus one night hour. An hour is
// billed at the night rate if any minute of it falls outside the day hours (e.g. 5:00 - 6:00 PM
// is day, 5:01 - 6:01 PM is night).
export function getCourtHourCharges(
  startTime: number,
  durationHours: number,
  dayRate: number,
  nightRate: number
): CourtHourCharge[] {
  return Array.from({ length: durationHours }, (_, i) => {
    const start = startTime + i * 60;
    const end = start + 60;
    const isDayRate = start >= COURT_DAY_START && end <= COURT_DAY_END;
    return { start, end, isDayRate, rate: isDayRate ? dayRate : nightRate };
  });
}

export function calculateCourtFee(
  startTime: number,
  durationHours: number,
  dayRate: number,
  nightRate: number
): number {
  return getCourtHourCharges(startTime, durationHours, dayRate, nightRate).reduce(
    (sum, charge) => sum + charge.rate,
    0
  );
}

// Formats minutes after midnight as e.g. "4:27 PM"; 1440 (end of day) reads as "12:00 AM".
export function formatCourtTime(minutes: number): string {
  const normalized = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hour = Math.floor(normalized / 60);
  const minute = normalized % 60;
  return `${hour % 12 === 0 ? 12 : hour % 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

export function formatTimeRange(range: CourtTimeRange): string {
  return `${formatCourtTime(range.start)} - ${formatCourtTime(range.end)}`;
}

export function formatReservationTime(reservation: { startTime: number; durationHours: number }): string {
  const hours = reservation.durationHours;
  return `${formatTimeRange(getReservationRange(reservation))} (${hours} ${hours === 1 ? "hr" : "hrs"})`;
}

// "HH:MM" (a `TimePicker` value) <-> minutes after midnight.
export function parseTimeInput(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

export function toTimeInput(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

// The open stretches of a day around the given (approved) reservation ranges.
export function getFreeRanges(taken: CourtTimeRange[]): CourtTimeRange[] {
  const free: CourtTimeRange[] = [];
  let cursor = 0;
  for (const range of [...taken].sort((a, b) => a.start - b.start)) {
    if (range.start > cursor) free.push({ start: cursor, end: range.start });
    cursor = Math.max(cursor, range.end);
  }
  if (cursor < MINUTES_PER_DAY) free.push({ start: cursor, end: MINUTES_PER_DAY });
  return free;
}

export function formatFee(amount: number): string {
  return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}`;
}

// `date` is a plain "YYYY-MM-DD" string; anchoring to local midnight avoids a UTC-parse day shift.
export function formatReservationDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatSubmissionDate(date: Date | string): string {
  return new Date(date).toLocaleString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// e.g. "Juan Dela Cruz on Dec 29, 2026, 4:00 PM - 6:00 PM (2 hrs)", with "Refund for" before an Expired one
export function nextReservationLabel(
  reservation: Pick<CourtReservation, "status" | "date" | "startTime" | "durationHours"> & { requesterName: string }
) {
  const prefix = reservation.status === "Expired" ? "Refund for " : "";
  return `${prefix}${reservation.requesterName} on ${formatReservationDate(reservation.date)}, ${formatReservationTime(reservation)}`;
}
