/**
 * Integration tests: the real client talks over real `fetch` to the mock
 * server. They cover both sides of the contract at once.
 */
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Booking, BookingInput } from '../domain';
import { createBookingHandlers } from '../mocks/handlers';
import { createMemoryStore } from '../mocks/store';
import { createBookingsApi } from './bookingsApi';
import { ApiError } from './errors';
import type { ApiFailure } from './errors';

const YESTERDAY = '2026-12-17';
const TODAY = '2026-12-18';
const TOMORROW = '2026-12-19';

/** The server's clock: Friday 18 December 2026, 10:10. */
const NOW = new Date(2026, 11, 18, 10, 10);

const store = createMemoryStore();
let nextId = 1;

const server = setupServer(
  ...createBookingHandlers({ store, now: () => NOW, createId: () => `id-${nextId++}` }),
);
const api = createBookingsApi({ baseUrl: 'http://api.test' });

const input = (start: string, end: string, date = TOMORROW): BookingInput => ({
  date,
  start,
  end,
});

const stored = (id: string, start: string, end: string, date = TOMORROW): Booking => ({
  id,
  date,
  start,
  end,
});

/** Resolves with the failure a call rejects with; fails the test if it succeeds. */
async function failureOf(call: Promise<unknown>): Promise<ApiFailure> {
  try {
    await call;
  } catch (error) {
    if (error instanceof ApiError) return error.failure;
    throw error;
  }
  throw new Error('Expected the request to fail');
}

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  store.write([]);
  nextId = 1;
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('list', () => {
  it('returns an empty list for a free day', async () => {
    await expect(api.list(TOMORROW)).resolves.toEqual([]);
  });

  it('returns only the requested date, ordered by start time', async () => {
    store.write([
      stored('late', '15:00', '16:00'),
      stored('other-day', '09:00', '10:00', TODAY),
      stored('early', '09:30', '10:00'),
    ]);
    const bookings = await api.list(TOMORROW);
    expect(bookings.map((booking) => booking.id)).toEqual(['early', 'late']);
  });

  it('rejects a malformed date', async () => {
    await expect(failureOf(api.list('tomorrow'))).resolves.toEqual({
      kind: 'validation',
      issues: [{ code: 'INVALID_DATE', field: 'date' }],
    });
  });
});

describe('create', () => {
  it('stores the booking and returns it with an id', async () => {
    const created = await api.create({ ...input('10:00', '11:00'), title: '  Планёрка  ' });
    expect(created).toEqual({
      id: 'id-1',
      date: TOMORROW,
      start: '10:00',
      end: '11:00',
      title: 'Планёрка',
    });
    await expect(api.list(TOMORROW)).resolves.toEqual([created]);
  });

  it('allows a booking that only touches an existing one', async () => {
    store.write([stored('a', '10:00', '11:00')]);
    await expect(api.create(input('11:00', '12:00'))).resolves.toMatchObject({ start: '11:00' });
  });

  it('answers 409 when the slot was taken behind the UI`s back', async () => {
    // The client loaded an empty day...
    await expect(api.list(TOMORROW)).resolves.toEqual([]);
    // ...then somebody else booked the slot...
    const taken = stored('theirs', '10:00', '11:00');
    store.write([taken]);
    // ...and the client submits what it still believes is free.
    await expect(failureOf(api.create(input('10:30', '11:30')))).resolves.toEqual({
      kind: 'conflict',
      conflictsWith: taken,
    });
    await expect(api.list(TOMORROW)).resolves.toEqual([taken]);
  });

  it('re-validates business rules on the server', async () => {
    await expect(failureOf(api.create(input('08:00', '12:00')))).resolves.toEqual({
      kind: 'validation',
      issues: [
        { code: 'OUTSIDE_WORKING_HOURS', field: 'start' },
        { code: 'TOO_LONG', field: 'end' },
      ],
    });
  });

  it('refuses past time using the server clock', async () => {
    await expect(failureOf(api.create(input('10:00', '11:00', TODAY)))).resolves.toEqual({
      kind: 'validation',
      issues: [{ code: 'START_IN_PAST', field: 'start' }],
    });
    await expect(failureOf(api.create(input('15:00', '16:00', YESTERDAY)))).resolves.toEqual({
      kind: 'validation',
      issues: [{ code: 'DATE_IN_PAST', field: 'date' }],
    });
  });
});

describe('update', () => {
  beforeEach(() => {
    store.write([stored('a', '10:00', '11:00'), stored('b', '11:00', '12:00')]);
  });

  it('applies a partial change and keeps the rest', async () => {
    await expect(api.update('a', { title: 'Демо' })).resolves.toEqual({
      ...stored('a', '10:00', '11:00'),
      title: 'Демо',
    });
  });

  it('does not conflict with itself', async () => {
    await expect(api.update('a', { start: '09:30', end: '10:30' })).resolves.toMatchObject({
      id: 'a',
      start: '09:30',
      end: '10:30',
    });
  });

  it('answers 409 when the new time hits another booking', async () => {
    await expect(failureOf(api.update('a', { end: '11:30' }))).resolves.toEqual({
      kind: 'conflict',
      conflictsWith: stored('b', '11:00', '12:00'),
    });
  });

  it('clears the title when it is set to an empty string', async () => {
    await api.update('a', { title: 'Демо' });
    const updated = await api.update('a', { title: '' });
    expect(updated).toEqual(stored('a', '10:00', '11:00'));
  });

  it('reports a booking that no longer exists', async () => {
    await expect(failureOf(api.update('gone', { end: '10:30' }))).resolves.toEqual({
      kind: 'not-found',
    });
  });

  it('locks a booking that has already started', async () => {
    store.write([stored('running', '10:00', '11:00', TODAY)]);
    await expect(failureOf(api.update('running', { end: '11:30' }))).resolves.toEqual({
      kind: 'locked',
    });
  });
});

describe('remove', () => {
  it('deletes the booking', async () => {
    store.write([stored('a', '10:00', '11:00')]);
    await expect(api.remove('a')).resolves.toBeUndefined();
    await expect(api.list(TOMORROW)).resolves.toEqual([]);
  });

  it('reports a booking that no longer exists', async () => {
    await expect(failureOf(api.remove('gone'))).resolves.toEqual({ kind: 'not-found' });
  });

  it('locks a booking that has already started', async () => {
    store.write([stored('running', '10:00', '11:00', TODAY)]);
    await expect(failureOf(api.remove('running'))).resolves.toEqual({ kind: 'locked' });
  });
});

describe('transport failures', () => {
  it('maps a failed fetch to a network failure and keeps the cause', async () => {
    const cause = new TypeError('Failed to fetch');
    const offline = createBookingsApi({ fetch: () => Promise.reject(cause) });
    const error = await offline.list(TOMORROW).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).failure).toEqual({ kind: 'network' });
    expect((error as ApiError).cause).toBe(cause);
  });

  it('lets a cancelled request surface as an AbortError, not an ApiError', async () => {
    const controller = new AbortController();
    controller.abort();
    const error = await api.list(TOMORROW, { signal: controller.signal }).catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(ApiError);
    expect((error as Error).name).toBe('AbortError');
  });

  it('maps an unexpected status to an unknown failure', async () => {
    const broken = createBookingsApi({
      fetch: () => Promise.resolve(new Response('Bad gateway', { status: 502 })),
    });
    await expect(failureOf(broken.list(TOMORROW))).resolves.toEqual({
      kind: 'unknown',
      status: 502,
    });
  });

  it('treats a 2xx response of the wrong shape as a failure', async () => {
    const odd = createBookingsApi({
      fetch: () => Promise.resolve(Response.json({ bookings: [] })),
    });
    await expect(failureOf(odd.list(TOMORROW))).resolves.toEqual({ kind: 'unknown', status: 200 });
  });
});
