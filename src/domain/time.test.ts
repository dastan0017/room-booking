import { describe, expect, it } from 'vitest';
import { formatTime, isValidDateKey, minutesOfDay, parseTime, toDateKey } from './time';

describe('parseTime', () => {
  it('converts HH:mm to minutes since midnight', () => {
    expect(parseTime('00:00')).toBe(0);
    expect(parseTime('09:30')).toBe(570);
    expect(parseTime('23:59')).toBe(1439);
  });

  it.each(['', '9:30', '24:00', '10:60', '10:5', '10.30', 'abc', ' 10:00'])(
    'rejects %j',
    (value) => {
      expect(parseTime(value)).toBeNull();
    },
  );
});

describe('formatTime', () => {
  it('is the inverse of parseTime', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(570)).toBe('09:30');
    expect(formatTime(1080)).toBe('18:00');
  });
});

describe('isValidDateKey', () => {
  it('accepts real calendar dates', () => {
    expect(isValidDateKey('2026-12-18')).toBe(true);
    expect(isValidDateKey('2028-02-29')).toBe(true);
  });

  it.each(['', '2026-2-3', '18.12.2026', '2026-13-01', '2026-02-30', '2027-02-29'])(
    'rejects %j',
    (value) => {
      expect(isValidDateKey(value)).toBe(false);
    },
  );
});

describe('local clock helpers', () => {
  const moment = new Date(2026, 0, 5, 9, 7, 45);

  it('formats the local date as a sortable key', () => {
    expect(toDateKey(moment)).toBe('2026-01-05');
  });

  it('reads minutes since midnight and drops seconds', () => {
    expect(minutesOfDay(moment)).toBe(9 * 60 + 7);
  });
});
