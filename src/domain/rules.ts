/**
 * Business rules for booking the meeting room.
 *
 * Pure functions with no React and no network. The form uses them for instant
 * feedback and the mock server uses the same module as the source of truth, so
 * both sides agree on the rules by construction.
 */
import { isValidDateKey, minutesOfDay, parseTime, toDateKey } from './time';
import type { Booking, BookingInput, TimeRange } from './types';

export const BOOKING_RULES = {
  /** 09:00 */
  dayStart: 9 * 60,
  /** 18:00 */
  dayEnd: 18 * 60,
  minDuration: 30,
  maxDuration: 120,
  /** Assumption: times snap to a 30-minute grid. Change here to allow e.g. 15. */
  step: 30,
  /** Not in the brief: a sanity limit so a title cannot grow without bound. */
  titleMaxLength: 80,
} as const;

export type BookingField = 'date' | 'start' | 'end' | 'title';

export type BookingIssueCode =
  | 'INVALID_DATE'
  | 'INVALID_TIME'
  | 'OUTSIDE_WORKING_HOURS'
  | 'OFF_STEP'
  | 'END_NOT_AFTER_START'
  | 'TOO_SHORT'
  | 'TOO_LONG'
  | 'DATE_IN_PAST'
  | 'START_IN_PAST'
  | 'TITLE_TOO_LONG'
  | 'CONFLICT';

/**
 * One broken rule. Carries a code and the field to attach it to, never a
 * message: wording belongs to the UI.
 */
export type BookingIssue =
  | { code: Exclude<BookingIssueCode, 'CONFLICT'>; field: BookingField }
  | { code: 'CONFLICT'; field: BookingField; conflictsWith: Booking };

export type ValidationContext = {
  /** Injected so the rules stay deterministic and testable. */
  now: Date;
  /** Known bookings; other dates are ignored. */
  existing: readonly Booking[];
  /** Id of the booking being edited, so it never conflicts with itself. */
  ignoreId?: string;
};

/** Touching edges do not overlap: 10:00-11:00 and 11:00-12:00 are compatible. */
export function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.start < b.end && b.start < a.end;
}

/** The first existing booking on the same date that overlaps the given range. */
export function findConflict(
  date: string,
  range: TimeRange,
  existing: readonly Booking[],
  ignoreId?: string,
): Booking | undefined {
  return existing.find((booking) => {
    if (booking.id === ignoreId || booking.date !== date) return false;
    const start = parseTime(booking.start);
    const end = parseTime(booking.end);
    return start !== null && end !== null && overlaps(range, { start, end });
  });
}

/**
 * Whether a booking has already begun (or lies on a past date).
 * Assumption: such bookings are read-only.
 */
export function hasStarted(booking: Pick<Booking, 'date' | 'start'>, now: Date): boolean {
  const today = toDateKey(now);
  if (booking.date !== today) return booking.date < today;
  const start = parseTime(booking.start);
  return start !== null && start < minutesOfDay(now);
}

/**
 * Checks an input against every rule and returns all issues found.
 * An empty array means the booking is acceptable.
 */
export function validateBooking(input: BookingInput, context: ValidationContext): BookingIssue[] {
  const issues: BookingIssue[] = [];
  const { dayStart, dayEnd, minDuration, maxDuration, step, titleMaxLength } = BOOKING_RULES;

  if (input.title !== undefined && input.title.trim().length > titleMaxLength) {
    issues.push({ code: 'TITLE_TOO_LONG', field: 'title' });
  }

  const dateIsValid = isValidDateKey(input.date);
  if (!dateIsValid) issues.push({ code: 'INVALID_DATE', field: 'date' });

  const start = parseTime(input.start);
  const end = parseTime(input.end);
  if (start === null) issues.push({ code: 'INVALID_TIME', field: 'start' });
  if (end === null) issues.push({ code: 'INVALID_TIME', field: 'end' });

  // Malformed values make the remaining checks meaningless.
  if (!dateIsValid || start === null || end === null) return issues;

  // Rule 1: both ends inside the working day.
  if (start < dayStart || start >= dayEnd) {
    issues.push({ code: 'OUTSIDE_WORKING_HOURS', field: 'start' });
  }
  if (end <= dayStart || end > dayEnd) {
    issues.push({ code: 'OUTSIDE_WORKING_HOURS', field: 'end' });
  }

  if ((start - dayStart) % step !== 0) issues.push({ code: 'OFF_STEP', field: 'start' });
  if ((end - dayStart) % step !== 0) issues.push({ code: 'OFF_STEP', field: 'end' });

  // Rules 2-4: order and duration.
  const duration = end - start;
  if (duration <= 0) {
    issues.push({ code: 'END_NOT_AFTER_START', field: 'end' });
  } else if (duration < minDuration) {
    issues.push({ code: 'TOO_SHORT', field: 'end' });
  } else if (duration > maxDuration) {
    issues.push({ code: 'TOO_LONG', field: 'end' });
  }

  // Rule 6: nothing in the past.
  const today = toDateKey(context.now);
  if (input.date < today) {
    issues.push({ code: 'DATE_IN_PAST', field: 'date' });
  } else if (input.date === today && start < minutesOfDay(context.now)) {
    issues.push({ code: 'START_IN_PAST', field: 'start' });
  }

  // Rules 5 and 7: no overlap, and an edited booking ignores itself.
  if (duration > 0) {
    const conflict = findConflict(input.date, { start, end }, context.existing, context.ignoreId);
    if (conflict) issues.push({ code: 'CONFLICT', field: 'start', conflictsWith: conflict });
  }

  return issues;
}
