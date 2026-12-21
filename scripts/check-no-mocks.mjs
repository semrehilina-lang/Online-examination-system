#!/usr/bin/env node
// Fails if the development mock API, its seed data, the MSW worker or development-only pages
// reach a production build (ADR-035).
//
// Each app is built the way production builds it, but with NEXT_PUBLIC_API_MOCKING=enabled,
// the worst case: the flag alone must not pull the mocks in. Then every file of the build
// output and of public/ is scanned for markers that only the mock code contains.
//
// Usage:
//   node scripts/check-no-mocks.mjs                 build and scan every app
//   node scripts/check-no-mocks.mjs --no-build      scan the existing build output
//   node scripts/check-no-mocks.mjs --scan <dir>    scan one directory (used to test this check)
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const apps = ['management', 'student', 'exam-player'];

/** Strings that exist only in packages/mocks, msw or the development-only pages. */
const markers = [
  { text: 'oes-mock-db', what: 'mock API state' },
  { text: 'oes-mock-controls', what: 'mock API controls' },
  { text: '[mock api]', what: 'mock API bootstrap' },
  { text: 'Classic-Exam-2026', what: 'seed password' },
  { text: 'superadmin@platform.example', what: 'seed accounts' },
  { text: 'brian.ochieng@greenfield.example', what: 'seed accounts' },
  { text: 'Development accounts', what: 'development sign-in panel' },
  { text: '[MSW]', what: 'msw library' },
  { text: 'mockServiceWorker', what: 'msw worker' },
  { text: 'Organic Chemistry Quiz', what: 'design-system page fixtures' },
];

// Not production output: compiler caches, and the development server's own build (Next 16).
const skipped = new Set(['.next/cache', '.next/dev']);

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const tail = relative(join(path, '..', '..'), path).replaceAll('\\', '/');
      if (skipped.has(tail)) continue;
      yield* files(path);
    } else {
      yield path;
    }
  }
}

function scan(dir) {
  const findings = [];
  if (!existsSync(dir)) return findings;
  for (const file of files(dir)) {
    if (/mockServiceWorker\.js$/.test(file)) {
      findings.push(`${relative(root, file)}: msw worker file`);
      continue;
    }
    if (statSync(file).size > 20 * 1024 * 1024) continue;
    const content = readFileSync(file, 'latin1');
    for (const marker of markers) {
      if (content.includes(marker.text)) {
        findings.push(`${relative(root, file)}: ${marker.what} ("${marker.text}")`);
      }
    }
  }
  return findings;
}

const args = process.argv.slice(2);
if (args[0] === '--scan') {
  const findings = scan(resolve(args[1] ?? '.'));
  for (const f of findings) console.error(`  ${f}`);
  process.exit(findings.length ? 1 : 0);
}

const build = !args.includes('--no-build');
let failed = false;
for (const app of apps) {
  const dir = join(root, 'apps', app);
  if (build) {
    console.log(`Building ${app} for production with NEXT_PUBLIC_API_MOCKING=enabled…`);
    const result = spawnSync('pnpm', ['run', 'build'], {
      cwd: dir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...process.env, NODE_ENV: 'production', NEXT_PUBLIC_API_MOCKING: 'enabled' },
    });
    if (result.status !== 0) {
      console.error(`check-no-mocks: the ${app} build failed.`);
      process.exit(1);
    }
  }
  if (!existsSync(join(dir, '.next'))) {
    console.error(`check-no-mocks: ${app} has no build output. Run without --no-build.`);
    process.exit(1);
  }
  const findings = [...scan(join(dir, '.next')), ...scan(join(dir, 'public'))];
  if (findings.length) {
    failed = true;
    console.error(`✗ ${app}: development-only code found in the production build:`);
    for (const f of findings) console.error(`  ${f}`);
  } else {
    console.log(`✓ ${app}: no mock API, seed data, msw or development pages in the build.`);
  }
}
process.exit(failed ? 1 : 0);
