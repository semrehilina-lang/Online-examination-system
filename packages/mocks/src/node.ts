import { setupServer } from 'msw/node';
import { createHandlers, type MockApiOptions } from './handlers';

export { createHandlers, type MockApiOptions } from './handlers';
export { createStore, memoryStorage, type MockStore } from './state';

/** Mock API for Vitest: one handler set per portal origin, each with its own memory state. */
export function setupMockServer(portals: MockApiOptions[]) {
  const sets = portals.map((p) => createHandlers(p));
  const server = setupServer(...sets.flatMap((s) => s.handlers));
  return { server, stores: sets.map((s) => s.store) };
}
