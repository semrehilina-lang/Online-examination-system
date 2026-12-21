import type { ErrorCode, SessionAudience } from '@oes/contracts';
import { createSeed, type Seed } from './seed';

/**
 * Mock "server" state. In the browser it lives in localStorage of the app's origin, which plays
 * the role of the host-only session cookie plus the server database: every tab of that origin
 * shares it, and other origins (the other portals) cannot see it. In node tests it lives in
 * memory. This is a development stand-in only and protects nothing.
 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

export interface MockSession {
  id: string;
  audience: SessionAudience;
  userId: string;
  csrfToken: string;
  mfaVerifiedAt: string | null;
  createdAt: string;
  lastSeenAt: string;
}

export interface MfaChallenge {
  id: string;
  userId: string;
  audience: SessionAudience;
  expiresAt: string;
  failures: number;
}

export interface MockDb extends Seed {
  /** Stands in for the host-only session cookie of this origin. */
  cookie: string | null;
  sessions: MockSession[];
  challenges: MfaChallenge[];
  /** Failed sign-in timestamps (epoch ms) per normalised identifier. */
  loginFailures: Record<string, number[]>;
}

/** Developer controls for exercising loading and error states (stored separately). */
export interface MockControls {
  /** Added to every response, in milliseconds. */
  latencyMs?: number;
  /** Endpoint id → error code to return instead of the real response. */
  fail?: Partial<Record<string, ErrorCode>>;
}

export const DB_KEY = 'oes-mock-db';
export const CONTROLS_KEY = 'oes-mock-controls';
const DB_VERSION = 1;

export interface MockStore {
  read(): MockDb;
  write(db: MockDb): void;
  /** Applies a change and saves it. */
  update<T>(change: (db: MockDb) => T): T;
  reset(): void;
  controls(): MockControls;
  setControls(controls: MockControls): void;
}

function freshDb(): MockDb {
  return { ...createSeed(), cookie: null, sessions: [], challenges: [], loginFailures: {} };
}

export function createStore(storage: StorageLike = memoryStorage()): MockStore {
  const read = (): MockDb => {
    const raw = storage.getItem(DB_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { version: number; db: MockDb };
        if (parsed.version === DB_VERSION) return parsed.db;
      } catch {
        // Corrupt or outdated state: start again from the seed.
      }
    }
    const db = freshDb();
    write(db);
    return db;
  };
  const write = (db: MockDb) =>
    storage.setItem(DB_KEY, JSON.stringify({ version: DB_VERSION, db }));
  return {
    read,
    write,
    update(change) {
      const db = read();
      const result = change(db);
      write(db);
      return result;
    },
    reset: () => write(freshDb()),
    controls() {
      try {
        return JSON.parse(storage.getItem(CONTROLS_KEY) ?? '{}') as MockControls;
      } catch {
        return {};
      }
    },
    setControls: (controls) => storage.setItem(CONTROLS_KEY, JSON.stringify(controls)),
  };
}

/** Random token (hex). Uses Web Crypto, available in browsers and Node 20+. */
export function randomToken(bytes = 32): string {
  const buf = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}
