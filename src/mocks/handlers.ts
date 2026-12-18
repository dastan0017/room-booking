/**
 * Mock implementation of the bookings API (see src/api/contract.ts).
 *
 * It behaves like a real server: it trusts nothing from the client and runs
 * every write through the domain rules again. That is what lets it answer 409
 * when the UI was working from a stale list.
 */
import { delay, http, HttpResponse } from 'msw';
import type { HttpHandler } from 'msw';
import { BOOKINGS_PATH } from '../api/contract';
import type { ApiErrorBody } from '../api/contract';
import { hasStarted, isValidDateKey, validateBooking } from '../domain';
import type { Booking, BookingInput, BookingIssue } from '../domain';
import type { BookingStore } from './store';

/** Switches the demo panel flips to provoke failures. */
export type MockFaults = {
  /** When set, the next list request answers 500 and the flag clears itself. */
  failNextList: boolean;
};

export type MockApiOptions = {
  store: BookingStore;
  faults?: MockFaults;
  /** The server's clock. Injected so tests can freeze it. */
  now?: () => Date;
  /** Artificial latency, so loading and submitting states are visible. */
  delayMs?: number;
  createId?: () => string;
};

type ConflictIssue = Extract<BookingIssue, { code: 'CONFLICT' }>;

const fail = (status: number, body: ApiErrorBody) => HttpResponse.json(body, { status });

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** Trims the title; an empty one is stored as "no title". */
const cleanTitle = (title: string | undefined): string | undefined => {
  const trimmed = title?.trim();
  return trimmed ? trimmed : undefined;
};

const toInput = (date: string, start: string, end: string, title?: string): BookingInput => {
  const cleaned = cleanTitle(title);
  return cleaned === undefined ? { date, start, end } : { date, start, end, title: cleaned };
};

/** Reads a full booking from a POST body, or null if the shape is wrong. */
function readInput(body: unknown): BookingInput | null {
  const record = asRecord(body);
  if (!record) return null;
  const { date, start, end, title } = record;
  if (typeof date !== 'string' || typeof start !== 'string' || typeof end !== 'string') return null;
  if (title !== undefined && typeof title !== 'string') return null;
  return toInput(date, start, end, title);
}

/** Applies a PATCH body on top of the stored booking, or null if the shape is wrong. */
function mergeChanges(current: Booking, body: unknown): BookingInput | null {
  const record = asRecord(body);
  if (!record) return null;
  const pick = (key: 'date' | 'start' | 'end' | 'title'): string | undefined | null => {
    if (!(key in record)) return current[key];
    const value = record[key];
    return typeof value === 'string' ? value : null;
  };
  const date = pick('date');
  const start = pick('start');
  const end = pick('end');
  const title = pick('title');
  if (typeof date !== 'string' || typeof start !== 'string' || typeof end !== 'string') return null;
  if (title === null) return null;
  return toInput(date, start, end, title);
}

/** Turns domain issues into the matching error response, or null if there are none. */
function rejection(issues: BookingIssue[]) {
  const others = issues.filter((issue) => issue.code !== 'CONFLICT');
  if (others.length > 0) {
    return fail(422, {
      code: 'VALIDATION_FAILED',
      issues: others.map(({ code, field }) => ({ code, field })),
    });
  }
  const conflict = issues.find((issue): issue is ConflictIssue => issue.code === 'CONFLICT');
  if (conflict) {
    return fail(409, { code: 'BOOKING_CONFLICT', conflictsWith: conflict.conflictsWith });
  }
  return null;
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return (await request.json()) as unknown;
  } catch {
    return undefined;
  }
}

export function createBookingHandlers({
  store,
  faults,
  now = () => new Date(),
  delayMs = 0,
  createId = () => crypto.randomUUID(),
}: MockApiOptions): HttpHandler[] {
  const wait = () => (delayMs > 0 ? delay(delayMs) : Promise.resolve());
  // A leading wildcard matches any origin, so the same handlers serve the
  // browser (relative URLs) and tests (absolute URLs).
  const collection = `*${BOOKINGS_PATH}`;
  const item = `*${BOOKINGS_PATH}/:id`;

  return [
    http.get(collection, async ({ request }) => {
      await wait();
      if (faults?.failNextList) {
        faults.failNextList = false;
        return new HttpResponse(null, { status: 500 });
      }
      const date = new URL(request.url).searchParams.get('date');
      if (date === null || !isValidDateKey(date)) {
        return fail(422, {
          code: 'VALIDATION_FAILED',
          issues: [{ code: 'INVALID_DATE', field: 'date' }],
        });
      }
      const bookings = store
        .read()
        .filter((booking) => booking.date === date)
        .sort((a, b) => a.start.localeCompare(b.start));
      return HttpResponse.json(bookings);
    }),

    http.post(collection, async ({ request }) => {
      await wait();
      const input = readInput(await readJson(request));
      if (!input) return fail(400, { code: 'BAD_REQUEST' });

      const existing = store.read();
      const rejected = rejection(validateBooking(input, { now: now(), existing }));
      if (rejected) return rejected;

      const booking: Booking = { id: createId(), ...input };
      store.write([...existing, booking]);
      return HttpResponse.json(booking, { status: 201 });
    }),

    http.patch(item, async ({ request, params }) => {
      await wait();
      const existing = store.read();
      const current = existing.find((booking) => booking.id === params.id);
      if (!current) return fail(404, { code: 'BOOKING_NOT_FOUND' });
      if (hasStarted(current, now())) return fail(403, { code: 'BOOKING_LOCKED' });

      const input = mergeChanges(current, await readJson(request));
      if (!input) return fail(400, { code: 'BAD_REQUEST' });

      const rejected = rejection(
        validateBooking(input, { now: now(), existing, ignoreId: current.id }),
      );
      if (rejected) return rejected;

      const updated: Booking = { id: current.id, ...input };
      store.write(existing.map((booking) => (booking.id === current.id ? updated : booking)));
      return HttpResponse.json(updated);
    }),

    http.delete(item, async ({ params }) => {
      await wait();
      const existing = store.read();
      const current = existing.find((booking) => booking.id === params.id);
      if (!current) return fail(404, { code: 'BOOKING_NOT_FOUND' });
      if (hasStarted(current, now())) return fail(403, { code: 'BOOKING_LOCKED' });

      store.write(existing.filter((booking) => booking.id !== current.id));
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}
