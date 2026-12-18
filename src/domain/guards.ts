import type { Booking } from './types';

/**
 * Runtime shape check for data that crosses a trust boundary
 * (API responses, localStorage). Checks structure only, not business rules.
 */
export function isBooking(value: unknown): value is Booking {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.date === 'string' &&
    typeof record.start === 'string' &&
    typeof record.end === 'string' &&
    (record.title === undefined || typeof record.title === 'string')
  );
}
