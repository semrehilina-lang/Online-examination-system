#!/usr/bin/env node
// Copies the Mock Service Worker script into an app's public folder for `pnpm dev`,
// and removes it before production builds (ADR-035). The copy is git-ignored.
// Usage (from an app folder): node ../../scripts/msw-worker.mjs <copy|remove> public
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const [action, publicDir = 'public'] = process.argv.slice(2);
const target = resolve(process.cwd(), publicDir, 'mockServiceWorker.js');

if (action === 'remove') {
  rmSync(target, { force: true });
  process.exit(0);
}

if (action !== 'copy') {
  console.error('Usage: msw-worker.mjs <copy|remove> [publicDir]');
  process.exit(2);
}

if (process.env.NEXT_PUBLIC_API_MOCKING !== 'enabled') {
  // Mocks are off: make sure no stale worker remains.
  rmSync(target, { force: true });
  process.exit(0);
}

const require = createRequire(join(process.cwd(), 'package.json'));
const source = join(require.resolve('msw/package.json'), '..', 'lib', 'mockServiceWorker.js');
if (!existsSync(source)) {
  console.error(`MSW worker script not found at ${source}`);
  process.exit(1);
}
mkdirSync(resolve(process.cwd(), publicDir), { recursive: true });
copyFileSync(source, target);
console.log(`MSW worker copied to ${publicDir}/mockServiceWorker.js (development only).`);
