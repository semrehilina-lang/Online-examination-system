import { setupWorker } from 'msw/browser';
import { createHandlers, type MockApiOptions } from './handlers';

/**
 * Starts the development mock API in the browser (ADR-035). Apps import this module only
 * through a dynamic import guarded by NODE_ENV === 'development' and
 * NEXT_PUBLIC_API_MOCKING === 'enabled', so production builds never contain it
 * (scripts/check-no-mocks.mjs verifies that).
 */
export async function startMockApi(audience: MockApiOptions['audience']): Promise<void> {
  const { handlers } = createHandlers({ audience, storage: window.localStorage });
  const worker = setupWorker(...handlers);
  await worker.start({
    // Only /api/v1 is mocked; everything else (pages, assets, HMR) goes to the dev server.
    onUnhandledRequest: 'bypass',
    quiet: true,
  });
  console.info(`[mock api] ${audience} mock API is running. Development only.`);
}

export { CONTROLS_KEY, DB_KEY } from './state';
