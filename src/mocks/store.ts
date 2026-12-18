import { isBooking } from '../domain';
import type { Booking } from '../domain';

/** The mock server's "database": the whole collection, read and written at once. */
export interface BookingStore {
  read(): Booking[];
  write(bookings: Booking[]): void;
}

export function createMemoryStore(initial: readonly Booking[] = []): BookingStore {
  let bookings = [...initial];
  return {
    read: () => [...bookings],
    write: (next) => {
      bookings = [...next];
    },
  };
}

export const STORAGE_KEY = 'room-booking:bookings';

/**
 * Keeps bookings in localStorage and re-reads them on every request. Two tabs
 * therefore share one "server", which makes a genuine 409 easy to reproduce:
 * book a slot in one tab, then submit a stale form in the other.
 */
export function createLocalStorageStore(key = STORAGE_KEY): BookingStore {
  return {
    read() {
      try {
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
        return Array.isArray(parsed) ? parsed.filter(isBooking) : [];
      } catch {
        return [];
      }
    },
    write(bookings) {
      try {
        localStorage.setItem(key, JSON.stringify(bookings));
      } catch {
        // Storage is full or blocked: the mock simply keeps nothing.
      }
    },
  };
}
