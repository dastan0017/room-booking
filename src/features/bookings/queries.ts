/** Server state: one cached list per day, and mutations that keep it fresh. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Booking, BookingInput } from '../../domain';
import { useBookingsApi } from './BookingsApiContext';

export const bookingKeys = {
  day: (date: string) => ['bookings', date] as const,
};

export function useDayBookings(date: string) {
  const api = useBookingsApi();
  return useQuery({
    queryKey: bookingKeys.day(date),
    queryFn: ({ signal }) => api.list(date, { signal }),
  });
}

export type SaveBookingVariables = {
  /** Present when an existing booking is being changed. */
  id?: string;
  input: BookingInput;
};

/**
 * Creates or updates a booking. The day is refetched after success and after
 * failure alike: a 409 means our list was stale, so it must be refreshed even
 * though nothing was saved. The mutation settles only once that refetch is
 * done, so the form never shows an error next to an outdated schedule.
 */
export function useSaveBooking(date: string) {
  const api = useBookingsApi();
  const queryClient = useQueryClient();
  return useMutation<Booking, Error, SaveBookingVariables>({
    mutationFn: ({ id, input }) =>
      id === undefined ? api.create(input) : api.update(id, input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: bookingKeys.day(date) }),
  });
}

export function useDeleteBooking(date: string) {
  const api = useBookingsApi();
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (id) => api.remove(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: bookingKeys.day(date) }),
  });
}
