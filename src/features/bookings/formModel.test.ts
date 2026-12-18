import { describe, expect, it } from 'vitest';
import type { Booking } from '../../domain';
import {
  durationOf,
  endOptions,
  startOptions,
  suggestEnd,
  toBookingInput,
  valuesForCreate,
  valuesForEdit,
  withStart,
} from './formModel';
import type { FormContext, TimeOption } from './formModel';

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

const context = (overrides: Partial<FormContext> = {}): FormContext => ({
  date: TOMORROW,
  bookings: [],
  now: NOW,
  ...overrides,
});

const pickable = (options: TimeOption[]): string[] =>
  options.filter((option) => option.unavailable === null).map((option) => option.value);

describe('startOptions', () => {
  it('offers every half hour from 09:00 to 17:30', () => {
    const options = startOptions(context());
    expect(options).toHaveLength(18);
    expect(options[0]?.value).toBe('09:00');
    expect(options.at(-1)?.value).toBe('17:30');
    expect(pickable(options)).toHaveLength(18);
  });

  it('marks times that have passed today', () => {
    const options = startOptions(context({ date: TODAY }));
    expect(options.slice(0, 4).map((option) => option.unavailable)).toEqual([
      'past',
      'past',
      'past',
      null,
    ]);
  });

  it('marks times inside another booking, but not the one touching its end', () => {
    const options = startOptions(context({ bookings: [booking('a', '10:00', '11:00')] }));
    const byValue = Object.fromEntries(options.map((option) => [option.value, option.unavailable]));
    expect(byValue['09:30']).toBeNull();
    expect(byValue['10:00']).toBe('busy');
    expect(byValue['10:30']).toBe('busy');
    expect(byValue['11:00']).toBeNull();
  });

  it('treats the edited booking`s own slot as free', () => {
    const bookings = [booking('a', '10:00', '11:00')];
    expect(pickable(startOptions(context({ bookings, ignoreId: 'a' })))).toContain('10:00');
  });
});

describe('endOptions', () => {
  it('spans 30 minutes to 2 hours after the start', () => {
    expect(pickable(endOptions('10:00', context()))).toEqual(['10:30', '11:00', '11:30', '12:00']);
  });

  it('stops at closing time', () => {
    expect(pickable(endOptions('17:00', context()))).toEqual(['17:30', '18:00']);
  });

  it('marks ends that would run into the next booking', () => {
    const options = endOptions('10:00', context({ bookings: [booking('a', '11:00', '12:00')] }));
    expect(pickable(options)).toEqual(['10:30', '11:00']);
    expect(options.map((option) => option.value)).toEqual(['10:30', '11:00', '11:30', '12:00']);
  });
});

describe('suggestEnd', () => {
  it('prefers one hour', () => {
    expect(suggestEnd('10:00', context())).toBe('11:00');
  });

  it('shrinks to the free time before the next booking', () => {
    expect(suggestEnd('10:00', context({ bookings: [booking('a', '10:30', '11:00')] }))).toBe(
      '10:30',
    );
  });

  it('still returns a concrete value when nothing is free', () => {
    expect(suggestEnd('10:00', context({ bookings: [booking('a', '10:00', '11:00')] }))).toBe(
      '10:30',
    );
  });
});

describe('form values', () => {
  it('prefills a new booking from the clicked slot', () => {
    expect(valuesForCreate(14 * 60, context())).toEqual({ start: '14:00', end: '15:00', title: '' });
  });

  it('prefills an edit from the booking', () => {
    expect(valuesForEdit({ ...booking('a', '10:00', '11:30'), title: 'Демо' })).toEqual({
      start: '10:00',
      end: '11:30',
      title: 'Демо',
    });
  });

  it('keeps the duration and the title when the start moves', () => {
    const moved = withStart({ start: '10:00', end: '11:30', title: 'Демо' }, '13:00', context());
    expect(moved).toEqual({ start: '13:00', end: '14:30', title: 'Демо' });
  });

  it('shortens the booking when the kept duration no longer fits', () => {
    const moved = withStart({ start: '10:00', end: '12:00', title: '' }, '17:00', context());
    expect(moved.end).toBe('18:00');
  });

  it('builds the API payload with a trimmed title', () => {
    expect(toBookingInput(TOMORROW, { start: '10:00', end: '11:00', title: '  Синк ' })).toEqual({
      date: TOMORROW,
      start: '10:00',
      end: '11:00',
      title: 'Синк',
    });
  });

  it('measures duration only for a valid range', () => {
    expect(durationOf({ start: '10:00', end: '11:30', title: '' })).toBe(90);
    expect(durationOf({ start: '11:00', end: '10:00', title: '' })).toBeNull();
  });
});
