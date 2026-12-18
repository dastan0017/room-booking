import { useCallback, useEffect, useState } from 'react';
import { isValidDateKey, toDateKey } from '../../domain';

/**
 * The current time, refreshed every half minute and whenever the tab becomes
 * visible again, so "past" slots stay accurate while the page is left open.
 */
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, intervalMs);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [intervalMs]);

  return now;
}

function readDateFromUrl(): string {
  const value = new URLSearchParams(window.location.search).get('date');
  return value !== null && isValidDateKey(value) ? value : toDateKey(new Date());
}

/**
 * The selected day, mirrored in the `?date=` query parameter. A reload or a
 * second tab therefore opens on the same day.
 */
export function useSelectedDate(): [string, (date: string) => void] {
  const [date, setDateState] = useState(readDateFromUrl);

  const setDate = useCallback((next: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('date', next);
    window.history.replaceState(null, '', url);
    setDateState(next);
  }, []);

  return [date, setDate];
}
