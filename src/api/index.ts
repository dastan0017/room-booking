import { createBookingsApi } from './bookingsApi';

export { createBookingsApi } from './bookingsApi';
export type { BookingsApi, BookingsApiOptions } from './bookingsApi';
export { ApiError, isApiError } from './errors';
export type { ApiFailure } from './errors';
export type { RemoteIssue } from './contract';

/**
 * The instance the app uses. To point it at a real backend, set VITE_API_URL
 * and VITE_API_MOCKS=off; no component code changes.
 */
export const bookingsApi = createBookingsApi({ baseUrl: import.meta.env.VITE_API_URL ?? '' });
