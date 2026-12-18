import { createContext, useContext } from 'react';
import { bookingsApi } from '../../api';
import type { BookingsApi } from '../../api';

/**
 * Components reach the backend through this context only. Swapping the
 * implementation (real API, test double) never touches a component.
 */
export const BookingsApiContext = createContext<BookingsApi>(bookingsApi);

export const useBookingsApi = (): BookingsApi => useContext(BookingsApiContext);
