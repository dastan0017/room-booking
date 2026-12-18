import { describe, expect, it } from 'vitest';
import { findConflict, hasStarted, overlaps, validateBooking } from './rules';
import type { BookingIssueCode, ValidationContext } from './rules';
import type { Booking, BookingInput } from './types';

const YESTERDAY = '2026-12-17';
const TODAY = '2026-12-18';
const TOMORROW = '2026-12-19';

/** Friday 18 December 2026, 10:10 local time. */
const NOW = new Date(2026, 11, 18, 10, 10);

const booking = (id: string, start: string, end: string, date = TOMORROW): Booking => ({
  id,
  date,
  start,
  end,
});

const input = (start: string, end: string, date = TOMORROW): BookingInput => ({
  date,
  start,
  end,
});

const codes = (
  candidate: BookingInput,
  context: Partial<ValidationContext> = {},
): BookingIssueCode[] =>
  validateBooking(candidate, { now: NOW, existing: [], ...context }).map((issue) => issue.code);

describe('overlaps', () => {
  it('treats touching edges as compatible', () => {
    expect(overlaps({ start: 600, end: 660 }, { start: 660, end: 720 })).toBe(false);
    expect(overlaps({ start: 660, end: 720 }, { start: 600, end: 660 })).toBe(false);
  });

  it('detects partial, containing and identical ranges', () => {
    expect(overlaps({ start: 600, end: 660 }, { start: 630, end: 690 })).toBe(true);
    expect(overlaps({ start: 600, end: 720 }, { start: 630, end: 660 })).toBe(true);
    expect(overlaps({ start: 600, end: 660 }, { start: 600, end: 660 })).toBe(true);
  });
});

describe('validateBooking', () => {
  it('accepts a regular booking', () => {
    expect(codes(input('10:00', '11:00'))).toEqual([]);
  });

  describe('malformed input', () => {
    it('reports a bad date and bad times together, then stops', () => {
      const issues = validateBooking(input('25:00', 'soon', '2026-02-30'), {
        now: NOW,
        existing: [],
      });
      expect(issues).toEqual([
        { code: 'INVALID_DATE', field: 'date' },
        { code: 'INVALID_TIME', field: 'start' },
        { code: 'INVALID_TIME', field: 'end' },
      ]);
    });
  });

  describe('rule 1: working hours 09:00-18:00', () => {
    it('accepts bookings that hug either edge of the day', () => {
      expect(codes(input('09:00', '09:30'))).toEqual([]);
      expect(codes(input('17:30', '18:00'))).toEqual([]);
    });

    it('rejects a start before opening', () => {
      expect(codes(input('08:30', '09:30'))).toEqual(['OUTSIDE_WORKING_HOURS']);
    });

    it('rejects an end after closing', () => {
      expect(codes(input('17:30', '18:30'))).toEqual(['OUTSIDE_WORKING_HOURS']);
    });
  });

  describe('rule 2: start before end', () => {
    it('rejects equal start and end', () => {
      expect(codes(input('10:00', '10:00'))).toEqual(['END_NOT_AFTER_START']);
    });

    it('rejects an end earlier than the start', () => {
      expect(codes(input('11:00', '10:00'))).toEqual(['END_NOT_AFTER_START']);
    });
  });

  describe('rules 3 and 4: duration between 30 minutes and 2 hours', () => {
    it('accepts exactly 30 minutes and exactly 2 hours', () => {
      expect(codes(input('10:00', '10:30'))).toEqual([]);
      expect(codes(input('10:00', '12:00'))).toEqual([]);
    });

    it('rejects anything longer than 2 hours', () => {
      expect(codes(input('10:00', '12:30'))).toEqual(['TOO_LONG']);
    });

    it('rejects anything shorter than 30 minutes', () => {
      // Off the 30-minute grid as well, hence both codes.
      expect(codes(input('10:00', '10:15'))).toEqual(['OFF_STEP', 'TOO_SHORT']);
    });
  });

  describe('time step (assumption: 30-minute grid)', () => {
    it('points at the field that is off the grid', () => {
      const issues = validateBooking(input('10:10', '11:00'), { now: NOW, existing: [] });
      expect(issues).toEqual([{ code: 'OFF_STEP', field: 'start' }]);
    });
  });

  describe('rule 5: no overlapping bookings', () => {
    const existing = [booking('a', '10:00', '11:00')];

    it('allows bookings that only touch an existing one', () => {
      expect(codes(input('09:00', '10:00'), { existing })).toEqual([]);
      expect(codes(input('11:00', '12:00'), { existing })).toEqual([]);
    });

    it('rejects an overlap and names the blocking booking', () => {
      const issues = validateBooking(input('10:30', '11:30'), { now: NOW, existing });
      expect(issues).toEqual([{ code: 'CONFLICT', field: 'start', conflictsWith: existing[0] }]);
    });

    it('rejects a booking that swallows an existing one', () => {
      expect(codes(input('09:30', '11:30'), { existing })).toEqual(['CONFLICT']);
    });

    it('ignores bookings on other dates', () => {
      const elsewhere = [booking('a', '10:00', '11:00', TODAY)];
      expect(codes(input('10:00', '11:00'), { existing: elsewhere })).toEqual([]);
    });
  });

  describe('rule 6: no booking in the past', () => {
    it('rejects past dates', () => {
      const issues = validateBooking(input('15:00', '16:00', YESTERDAY), {
        now: NOW,
        existing: [],
      });
      expect(issues).toEqual([{ code: 'DATE_IN_PAST', field: 'date' }]);
    });

    it('rejects a slot today that has already begun', () => {
      // It is 10:10, so the 10:00 slot is gone.
      expect(codes(input('10:00', '11:00', TODAY))).toEqual(['START_IN_PAST']);
    });

    it('accepts the next slot today', () => {
      expect(codes(input('10:30', '11:00', TODAY))).toEqual([]);
    });

    it('accepts a slot starting at the current minute', () => {
      const atHalfPast = new Date(2026, 11, 18, 10, 30, 40);
      expect(codes(input('10:30', '11:00', TODAY), { now: atHalfPast })).toEqual([]);
    });
  });

  describe('rule 7: editing', () => {
    const existing = [booking('a', '10:00', '11:00'), booking('b', '11:00', '12:00')];

    it('lets a booking keep or shift its own slot', () => {
      expect(codes(input('10:00', '11:00'), { existing, ignoreId: 'a' })).toEqual([]);
      expect(codes(input('09:30', '10:30'), { existing, ignoreId: 'a' })).toEqual([]);
    });

    it('still rejects a clash with another booking', () => {
      const issues = validateBooking(input('10:00', '11:30'), {
        now: NOW,
        existing,
        ignoreId: 'a',
      });
      expect(issues).toEqual([{ code: 'CONFLICT', field: 'start', conflictsWith: existing[1] }]);
    });
  });
});

describe('title', () => {
  it('is optional and limited to 80 characters', () => {
    const base = input('10:00', '11:00');
    expect(codes({ ...base, title: 'x'.repeat(80) })).toEqual([]);
    expect(validateBooking({ ...base, title: 'x'.repeat(81) }, { now: NOW, existing: [] })).toEqual([
      { code: 'TITLE_TOO_LONG', field: 'title' },
    ]);
  });
});

describe('findConflict', () => {
  it('skips stored bookings with unreadable times instead of throwing', () => {
    const broken = [booking('x', 'oops', '11:00')];
    expect(findConflict(TOMORROW, { start: 600, end: 660 }, broken)).toBeUndefined();
  });
});

describe('hasStarted (assumption: started bookings are read-only)', () => {
  it('is true for past dates and false for future dates', () => {
    expect(hasStarted({ date: YESTERDAY, start: '17:00' }, NOW)).toBe(true);
    expect(hasStarted({ date: TOMORROW, start: '09:00' }, NOW)).toBe(false);
  });

  it('compares against the clock for today', () => {
    expect(hasStarted({ date: TODAY, start: '10:00' }, NOW)).toBe(true);
    expect(hasStarted({ date: TODAY, start: '10:30' }, NOW)).toBe(false);
  });
});
