import { setupWorker } from 'msw/browser';
import { createBookingHandlers } from './handlers';
import { createLocalStorageStore } from './store';

export const worker = setupWorker(
  ...createBookingHandlers({ store: createLocalStorageStore(), delayMs: 400 }),
);
