import { setupWorker } from 'msw/browser';
import type { ReactNode } from 'react';
import { createDemoControls } from './demo';
import { DemoPanel } from './DemoPanel';
import { createBookingHandlers } from './handlers';
import type { MockFaults } from './handlers';
import { seedBookings } from './seed';
import { createLocalStorageStore, STORAGE_KEY } from './store';

/**
 * Starts the mock server in the browser and returns the demo panel that
 * controls it. Everything mock-related stays behind this one entry point.
 */
export async function startMockServer(): Promise<ReactNode> {
  const store = createLocalStorageStore();
  const faults: MockFaults = { failNextList: false };

  // First visit only: an existing (even empty) collection is left alone.
  if (localStorage.getItem(STORAGE_KEY) === null) store.write(seedBookings(new Date()));

  const worker = setupWorker(...createBookingHandlers({ store, faults, delayMs: 400 }));
  await worker.start({ onUnhandledFrame: 'bypass', quiet: true });

  return <DemoPanel controls={createDemoControls(store, faults)} />;
}
