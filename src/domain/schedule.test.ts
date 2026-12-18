import { describe, expect, it } from 'vitest';
import { buildDaySchedule } from './schedule';
import type { DaySegment } from './schedule';
import { formatTime } from './time';
import type { Booking } from './types';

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

/** Compact, readable form: "09:00-09:30 free", "10:00-11:00 booking:a". */
const describeSegments = (segments: DaySegment[]): string[] =>
  segments.map((segment) => {
    const range = `${formatTime(segment.start)}-${formatTime(segment.end)}`;
    if (segment.kind === 'booking') {
      return `${range} booking:${segment.booking.id}${segment.started ? ' started' : ''}`;
    }
    return `${range} ${segment.past ? 'past' : segment.bookable ? 'free' : 'gap'}`;
  });

describe('buildDaySchedule', () => {
  it('splits an empty day into eighteen bookable half-hour slots', () => {
    const segments = buildDaySchedule(TOMORROW, [], NOW);
    expect(segments).toHaveLength(18);
    expect(segments.every((segment) => segment.kind === 'free' && segment.bookable)).toBe(true);
    expect(segments[0]).toMatchObject({ start: 9 * 60, end: 9 * 60 + 30 });
    expect(segments.at(-1)).toMatchObject({ start: 17 * 60 + 30, end: 18 * 60 });
  });

  it('covers the whole working day without gaps or overlaps', () => {
    const segments = buildDaySchedule(
      TOMORROW,
      [booking('a', '10:00', '11:30'), booking('b', '11:30', '12:00'), booking('c', '16:00', '18:00')],
      NOW,
    );
    expect(segments[0]?.start).toBe(9 * 60);
    expect(segments.at(-1)?.end).toBe(18 * 60);
    segments.slice(1).forEach((segment, index) => {
      expect(segment.start).toBe(segments[index]?.end);
    });
  });

  it('places bookings in time order regardless of input order', () => {
    const segments = buildDaySchedule(
      TOMORROW,
      [booking('late', '17:00', '18:00'), booking('early', '09:00', '10:00')],
      NOW,
    );
    expect(describeSegments(segments).filter((line) => line.includes('booking'))).toEqual([
      '09:00-10:00 booking:early',
      '17:00-18:00 booking:late',
    ]);
  });

  it('ignores bookings on other dates', () => {
    const segments = buildDaySchedule(TOMORROW, [booking('x', '10:00', '11:00', TODAY)], NOW);
    expect(segments.some((segment) => segment.kind === 'booking')).toBe(false);
  });

  it('marks slots that have begun today as past and the rest as bookable', () => {
    const lines = describeSegments(buildDaySchedule(TODAY, [], NOW));
    expect(lines.slice(0, 4)).toEqual([
      '09:00-09:30 past',
      '09:30-10:00 past',
      '10:00-10:30 past',
      '10:30-11:00 free',
    ]);
  });

  it('marks every slot of a past date as past', () => {
    const segments = buildDaySchedule(YESTERDAY, [], NOW);
    expect(segments.every((segment) => segment.kind === 'free' && segment.past)).toBe(true);
  });

  it('flags bookings that have already started', () => {
    const lines = describeSegments(
      buildDaySchedule(
        TODAY,
        [booking('running', '10:00', '11:00', TODAY), booking('later', '15:00', '16:00', TODAY)],
        NOW,
      ),
    );
    expect(lines).toContain('10:00-11:00 booking:running started');
    expect(lines).toContain('15:00-16:00 booking:later');
  });

  describe('untidy server data', () => {
    it('skips bookings with unreadable times', () => {
      const segments = buildDaySchedule(TOMORROW, [booking('bad', 'oops', '11:00')], NOW);
      expect(segments).toHaveLength(18);
    });

    it('clips a booking that sticks out of the working day', () => {
      const lines = describeSegments(buildDaySchedule(TOMORROW, [booking('a', '08:00', '09:30')], NOW));
      expect(lines[0]).toBe('09:00-09:30 booking:a');
    });

    it('keeps the grid when a booking is off the 30-minute step', () => {
      const lines = describeSegments(buildDaySchedule(TOMORROW, [booking('a', '10:15', '10:45')], NOW));
      expect(lines.slice(2, 6)).toEqual([
        '10:00-10:15 gap',
        '10:15-10:45 booking:a',
        '10:45-11:00 gap',
        '11:00-11:30 free',
      ]);
    });

    it('never draws overlapping bookings on top of each other', () => {
      const segments = buildDaySchedule(
        TOMORROW,
        [booking('a', '10:00', '11:00'), booking('b', '10:30', '11:30')],
        NOW,
      );
      const bookings = describeSegments(segments).filter((line) => line.includes('booking'));
      expect(bookings).toEqual(['10:00-11:00 booking:a', '11:00-11:30 booking:b']);
    });
  });
});
