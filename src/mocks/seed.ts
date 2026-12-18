import { shiftDateKey, toDateKey } from '../domain';
import type { Booking } from '../domain';

/** A few bookings around "now", so the demo does not open on an empty room. */
export function seedBookings(now: Date): Booking[] {
  const today = toDateKey(now);
  const tomorrow = shiftDateKey(today, 1);
  return [
    { id: 'seed-1', date: today, start: '09:30', end: '10:30', title: 'Стендап команды' },
    { id: 'seed-2', date: today, start: '15:00', end: '16:30', title: 'Собеседование' },
    { id: 'seed-3', date: tomorrow, start: '10:00', end: '11:00', title: 'Планёрка' },
    { id: 'seed-4', date: tomorrow, start: '11:00', end: '12:00' },
    { id: 'seed-5', date: tomorrow, start: '14:00', end: '16:00', title: 'Демо для клиента' },
  ];
}
