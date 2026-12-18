/**
 * Time helpers. All arithmetic happens in minutes since midnight, so the rules
 * never compare "HH:mm" strings or touch Date objects directly.
 *
 * Assumption: the room and the user share one timezone, so "now" is read in
 * local time.
 */

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (value: number): string => String(value).padStart(2, '0');

/** "09:30" -> 570. Returns null for anything that is not a strict HH:mm. */
export function parseTime(value: string): number | null {
  const match = TIME_PATTERN.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** 570 -> "09:30". */
export function formatTime(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** True only for a real calendar date written as YYYY-MM-DD ("2026-02-30" fails). */
export function isValidDateKey(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** Local calendar date of a Date as YYYY-MM-DD. Such keys sort chronologically as strings. */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Minutes since local midnight; seconds are dropped. */
export function minutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** Local midnight of a YYYY-MM-DD key, or null if the key is not a real date. */
export function fromDateKey(key: string): Date | null {
  const match = DATE_PATTERN.exec(key);
  if (!match || !isValidDateKey(key)) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Moves a date key by whole days: ("2026-12-31", 1) -> "2027-01-01". */
export function shiftDateKey(key: string, days: number): string {
  const date = fromDateKey(key);
  if (!date) return key;
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}
