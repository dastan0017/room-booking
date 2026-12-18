import { buildDaySchedule, formatTime, validateBooking } from '../domain';
import type { Booking, BookingInput } from '../domain';
import type { MockFaults } from './handlers';
import { seedBookings } from './seed';
import type { BookingStore } from './store';

/** Levers for reviewers: provoke the situations that are hard to reach by hand. */
export type DemoControls = {
  /**
   * Books the first free slot of the day straight in the store, as another
   * user would. The page is not told, so its list goes stale on purpose.
   */
  bookAsColleague: (date: string) => Booking | null;
  /** Makes the next list request answer 500. */
  failNextList: () => void;
  /** Restores the initial demo data. */
  reset: () => void;
};

export function createDemoControls(
  store: BookingStore,
  faults: MockFaults,
  now: () => Date = () => new Date(),
): DemoControls {
  return {
    bookAsColleague(date) {
      const existing = store.read();
      const slot = buildDaySchedule(date, existing, now()).find(
        (segment) => segment.kind === 'free' && segment.bookable,
      );
      if (!slot) return null;

      for (const duration of [60, 30]) {
        const input: BookingInput = {
          date,
          start: formatTime(slot.start),
          end: formatTime(slot.start + duration),
          title: 'Коллега (демо)',
        };
        if (validateBooking(input, { now: now(), existing }).length === 0) {
          const booking: Booking = { id: crypto.randomUUID(), ...input };
          store.write([...existing, booking]);
          return booking;
        }
      }
      return null;
    },
    failNextList() {
      faults.failNextList = true;
    },
    reset() {
      store.write(seedBookings(now()));
    },
  };
}
