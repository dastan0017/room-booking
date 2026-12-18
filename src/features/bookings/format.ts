import { formatTime, fromDateKey } from '../../domain';
import type { Booking, TimeRange } from '../../domain';

const dayFormat = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const plural = new Intl.PluralRules('ru-RU');

/** "2026-12-18" -> "пятница, 18 декабря". */
export function formatDay(dateKey: string): string {
  const date = fromDateKey(dateKey);
  return date ? dayFormat.format(date) : dateKey;
}

/** "10:00–11:30", with an en dash as Russian typography expects for ranges. */
export function formatRange(range: TimeRange): string {
  return `${formatTime(range.start)}–${formatTime(range.end)}`;
}

export function formatBookingRange(booking: Pick<Booking, 'start' | 'end'>): string {
  return `${booking.start}–${booking.end}`;
}

/** 90 -> "1 ч 30 мин". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 ? `${hours} ч` : '', rest > 0 ? `${rest} мин` : ''].filter(Boolean).join(' ');
}

/** 1 -> "1 бронь", 3 -> "3 брони", 5 -> "5 броней". */
export function formatBookingCount(count: number): string {
  const forms: Partial<Record<Intl.LDMLPluralRule, string>> = {
    one: 'бронь',
    few: 'брони',
    many: 'броней',
  };
  return `${count} ${forms[plural.select(count)] ?? 'броней'}`;
}

/** "10:00–11:00 «Планёрка»", or just the range when there is no title. */
export function describeBooking(booking: Booking): string {
  const range = formatBookingRange(booking);
  return booking.title ? `${range} «${booking.title}»` : range;
}
