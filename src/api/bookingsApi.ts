import { isBooking } from '../domain';
import type { Booking, BookingInput } from '../domain';
import { BOOKINGS_PATH } from './contract';
import { ApiError } from './errors';
import { requestJson } from './http';
import type { HttpConfig } from './http';

/**
 * What the UI knows about the backend. Components depend on this interface
 * only, so the transport behind it can change without touching them.
 */
export interface BookingsApi {
  list(date: string, options?: { signal?: AbortSignal }): Promise<Booking[]>;
  create(input: BookingInput): Promise<Booking>;
  update(id: string, changes: Partial<BookingInput>): Promise<Booking>;
  remove(id: string): Promise<void>;
}

export type BookingsApiOptions = {
  baseUrl?: string;
  fetch?: typeof fetch;
};

/** A 2xx response that does not look like a booking is still a failure. */
function expectBooking(payload: unknown, status: number): Booking {
  if (!isBooking(payload)) throw new ApiError({ kind: 'unknown', status });
  return payload;
}

export function createBookingsApi(options: BookingsApiOptions = {}): BookingsApi {
  const config: HttpConfig = {
    baseUrl: options.baseUrl ?? '',
    // Resolved per call rather than captured, so tools that patch the global
    // fetch after this module loads (MSW in tests) are still honoured.
    fetch: options.fetch ?? ((input, init) => globalThis.fetch(input, init)),
  };
  const itemPath = (id: string) => `${BOOKINGS_PATH}/${encodeURIComponent(id)}`;

  return {
    async list(date, { signal } = {}) {
      const query = new URLSearchParams({ date });
      const payload = await requestJson(config, `${BOOKINGS_PATH}?${query}`, { signal });
      if (!Array.isArray(payload) || !payload.every(isBooking)) {
        throw new ApiError({ kind: 'unknown', status: 200 });
      }
      return payload;
    },

    async create(input) {
      const payload = await requestJson(config, BOOKINGS_PATH, { method: 'POST', body: input });
      return expectBooking(payload, 201);
    },

    async update(id, changes) {
      const payload = await requestJson(config, itemPath(id), { method: 'PATCH', body: changes });
      return expectBooking(payload, 200);
    },

    async remove(id) {
      await requestJson(config, itemPath(id), { method: 'DELETE' });
    },
  };
}
