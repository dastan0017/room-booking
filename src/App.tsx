import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { bookingsApi, isApiError } from './api';
import type { BookingsApi } from './api';
import { BookingsApiContext } from './features/bookings/BookingsApiContext';
import { BookingsPage } from './features/bookings/BookingsPage';

type AppProps = {
  /** The backend to talk to. Defaults to the HTTP client; tests pass a double. */
  api?: BookingsApi;
  /** Optional extras rendered under the page, e.g. the demo panel of the mock server. */
  devTools?: ReactNode;
};

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Only a lost connection is worth an automatic retry; a 4xx or 5xx
        // answer will not change by asking again.
        retry: (failureCount, error) =>
          isApiError(error) && error.failure.kind === 'network' && failureCount < 2,
      },
      mutations: { retry: false },
    },
  });
}

export default function App({ api = bookingsApi, devTools }: AppProps) {
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <BookingsApiContext value={api}>
        <BookingsPage />
        {devTools}
      </BookingsApiContext>
    </QueryClientProvider>
  );
}
