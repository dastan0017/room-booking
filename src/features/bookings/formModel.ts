/**
 * Pure helpers behind the booking form: which times to offer, what to prefill
 * and how to turn form values into an API payload. No React in here.
 */
import { BOOKING_RULES, findConflict, formatTime, minutesOfDay, parseTime, toDateKey } from '../../domain';
import type { Booking, BookingInput } from '../../domain';

export type FormValues = {
  /** HH:mm */
  start: string;
  /** HH:mm */
  end: string;
  title: string;
};

export type FormContext = {
  date: string;
  bookings: readonly Booking[];
  now: Date;
  /** The booking being edited; its own slot counts as free. */
  ignoreId?: string;
};

export type TimeOption = {
  value: string;
  /** Why the option cannot be picked, if it cannot. */
  unavailable: 'past' | 'busy' | null;
};

const PREFERRED_DURATION = 60;

/** Every start time on the grid, each marked if it has passed or is taken. */
export function startOptions({ date, bookings, now, ignoreId }: FormContext): TimeOption[] {
  const { dayStart, dayEnd, step, minDuration } = BOOKING_RULES;
  const today = toDateKey(now);
  const nowMinutes = minutesOfDay(now);
  const options: TimeOption[] = [];

  for (let start = dayStart; start + minDuration <= dayEnd; start += step) {
    const past = date < today || (date === today && start < nowMinutes);
    const busy = findConflict(date, { start, end: start + minDuration }, bookings, ignoreId);
    options.push({
      value: formatTime(start),
      unavailable: past ? 'past' : busy ? 'busy' : null,
    });
  }
  return options;
}

/** End times allowed by the duration limits for a given start, each marked if it would overlap. */
export function endOptions(startValue: string, context: FormContext): TimeOption[] {
  const { dayEnd, step, minDuration, maxDuration } = BOOKING_RULES;
  const start = parseTime(startValue);
  if (start === null) return [];

  const options: TimeOption[] = [];
  const latest = Math.min(start + maxDuration, dayEnd);
  for (let end = start + minDuration; end <= latest; end += step) {
    const busy = findConflict(context.date, { start, end }, context.bookings, context.ignoreId);
    options.push({ value: formatTime(end), unavailable: busy ? 'busy' : null });
  }
  return options;
}

/**
 * The best end for a start: as close to the wanted duration as the free time
 * allows, never beyond it. Falls back to the minimum when nothing is free, so
 * the form still shows a concrete value next to its error.
 */
export function suggestEnd(
  startValue: string,
  context: FormContext,
  wantedDuration = PREFERRED_DURATION,
): string {
  const start = parseTime(startValue);
  if (start === null) return startValue;

  const free = endOptions(startValue, context).filter((option) => option.unavailable === null);
  const fitting = free.filter((option) => (parseTime(option.value) ?? 0) - start <= wantedDuration);
  const best = fitting.at(-1) ?? free[0];
  return best?.value ?? formatTime(start + BOOKING_RULES.minDuration);
}

export function valuesForCreate(start: number, context: FormContext): FormValues {
  const startValue = formatTime(start);
  return { start: startValue, end: suggestEnd(startValue, context), title: '' };
}

export function valuesForEdit(booking: Booking): FormValues {
  return { start: booking.start, end: booking.end, title: booking.title ?? '' };
}

/** Moves the start and keeps the duration where possible. */
export function withStart(values: FormValues, start: string, context: FormContext): FormValues {
  const previousStart = parseTime(values.start);
  const previousEnd = parseTime(values.end);
  const duration =
    previousStart !== null && previousEnd !== null && previousEnd > previousStart
      ? previousEnd - previousStart
      : PREFERRED_DURATION;
  return { ...values, start, end: suggestEnd(start, context, duration) };
}

export function toBookingInput(date: string, values: FormValues): BookingInput {
  return { date, start: values.start, end: values.end, title: values.title.trim() };
}

/** Duration in minutes, or null while the values do not form a valid range. */
export function durationOf(values: FormValues): number | null {
  const start = parseTime(values.start);
  const end = parseTime(values.end);
  return start !== null && end !== null && end > start ? end - start : null;
}
