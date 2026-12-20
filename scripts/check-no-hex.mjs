#!/usr/bin/env node
// Fails if app or component code contains a raw hex colour (AGENTS.md design system rules).
// Colours live only in packages/ui/src/styles/tokens.css. ESLint enforces the same rule for
// string literals; this check also covers CSS, class names in templates and SVG markup.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const scanned = ['apps', 'packages/ui/src'];
const allowed = new Set(['packages/ui/src/styles/tokens.css']);
const extensions = /\.(tsx?|jsx?|mjs|css)$/;
const ignoredDirs = new Set(['node_modules', '.next', 'public', 'dist', 'coverage']);
// #abc, #aabbcc or #aabbccdd not followed by more hex digits or word characters.
const hex = /(?<![\w&])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![\w-])/g;

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (ignoredDirs.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (extensions.test(entry.name)) yield path;
  }
}

const findings = [];
for (const base of scanned) {
  for (const file of files(join(root, base))) {
    const rel = relative(root, file).replaceAll('\\', '/');
    if (allowed.has(rel)) continue;
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        for (const match of line.matchAll(hex)) findings.push(`${rel}:${i + 1}: ${match[0]}`);
      });
  }
}

if (findings.length) {
  console.error('Raw hex colours found. Use a design token instead:');
  for (const f of findings) console.error(`  ${f}`);
  process.exit(1);
}
console.log('✓ No raw hex colours outside packages/ui/src/styles/tokens.css.');
