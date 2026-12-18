/**
 * Turns a day's bookings into a continuous, ordered list of segments from
 * opening to closing time. The timeline renders this list as is.
 */
import { BOOKING_RULES, hasStarted } from './rules';
import { minutesOfDay, parseTime, toDateKey } from './time';
import type { Booking, TimeRange } from './types';

export type FreeSegment = TimeRange & {
  kind: 'free';
  /** The slot's start has passed, or the whole date has. */
  past: boolean;
  /** A new booking may start here: not past, on the grid, long enough. */
  bookable: boolean;
};

export type BookingSegment = TimeRange & {
  kind: 'booking';
  booking: Booking;
  /** Already begun, therefore read-only. */
  started: boolean;
};

export type DaySegment = FreeSegment | BookingSegment;

export function buildDaySchedule(
  date: string,
  bookings: readonly Booking[],
  now: Date,
): DaySegment[] {
  const { dayStart, dayEnd, step, minDuration } = BOOKING_RULES;
  const today = toDateKey(now);
  const nowMinutes = minutesOfDay(now);
  const isPast = (start: number) => date < today || (date === today && start < nowMinutes);

  // Data from a server is not guaranteed to be tidy: drop unreadable entries
  // and clip anything that sticks out of the working day.
  const ranges = bookings
    .flatMap((booking) => {
      if (booking.date !== date) return [];
      const start = parseTime(booking.start);
      const end = parseTime(booking.end);
      if (start === null || end === null) return [];
      const clipped = { start: Math.max(start, dayStart), end: Math.min(end, dayEnd) };
      return clipped.end > clipped.start ? [{ booking, ...clipped }] : [];
    })
    .sort((a, b) => a.start - b.start);

  const segments: DaySegment[] = [];

  /** Fills a gap with free slots, cut along the step grid. */
  const pushFree = (from: number, to: number) => {
    let start = from;
    while (start < to) {
      const nextGridLine = dayStart + (Math.floor((start - dayStart) / step) + 1) * step;
      const end = Math.min(nextGridLine, to);
      const past = isPast(start);
      const onGrid = (start - dayStart) % step === 0;
      segments.push({
        kind: 'free',
        start,
        end,
        past,
        bookable: !past && onGrid && to - start >= minDuration,
      });
      start = end;
    }
  };

  let cursor = dayStart;
  for (const range of ranges) {
    // Overlaps should not exist; if they do, never draw two bookings on top of each other.
    if (range.end <= cursor) continue;
    const start = Math.max(range.start, cursor);
    pushFree(cursor, start);
    segments.push({
      kind: 'booking',
      start,
      end: range.end,
      booking: range.booking,
      started: hasStarted(range.booking, now),
    });
    cursor = range.end;
  }
  pushFree(cursor, dayEnd);

  return segments;
}
