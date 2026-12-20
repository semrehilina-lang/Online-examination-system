import type { HttpHandler } from 'msw';
import type { MockContext } from '../http';
import { createStore, type MockStore, type StorageLike } from '../state';
import { identityHandlers } from './identity';

export interface MockApiOptions {
  /** '' for same-origin browser requests; an absolute origin in node tests. */
  baseUrl?: string;
  audience: MockContext['audience'];
  /** Where the mock state lives. Defaults to memory. */
  storage?: StorageLike;
  store?: MockStore;
  now?: () => Date;
}

/** All mock API handlers for one portal. Later stages add their areas here. */
export function createHandlers(options: MockApiOptions): {
  handlers: HttpHandler[];
  store: MockStore;
} {
  const store = options.store ?? createStore(options.storage);
  const ctx: MockContext = {
    baseUrl: options.baseUrl ?? '',
    audience: options.audience,
    store,
    now: options.now ?? (() => new Date()),
  };
  return { handlers: [...identityHandlers(ctx)], store };
}
