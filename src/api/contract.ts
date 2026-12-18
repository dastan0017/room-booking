/**
 * Wire-level contract of the bookings API.
 *
 *   GET    /api/bookings?date=YYYY-MM-DD  -> 200 Booking[]
 *   POST   /api/bookings                  -> 201 Booking
 *   PATCH  /api/bookings/:id              -> 200 Booking
 *   DELETE /api/bookings/:id              -> 204
 *
 * Errors come back as JSON with a machine-readable `code`:
 *
 *   400 BAD_REQUEST        body is not readable JSON of the expected shape
 *   403 BOOKING_LOCKED     the booking has already started and is read-only
 *   404 BOOKING_NOT_FOUND  no booking with this id (e.g. deleted elsewhere)
 *   409 BOOKING_CONFLICT   the slot overlaps another booking
 *   422 VALIDATION_FAILED  a business rule other than overlap is broken
 */
import type { Booking } from '../domain';

export const BOOKINGS_PATH = '/api/bookings';

/** A broken rule as the server reports it: plain strings, not yet trusted. */
export type RemoteIssue = {
  code: string;
  field: string;
};

export type ApiErrorBody =
  | { code: 'BAD_REQUEST' }
  | { code: 'BOOKING_LOCKED' }
  | { code: 'BOOKING_NOT_FOUND' }
  | { code: 'BOOKING_CONFLICT'; conflictsWith: Booking }
  | { code: 'VALIDATION_FAILED'; issues: RemoteIssue[] };
