// Shared ESLint flat configs for the monorepo.
// Usage in a workspace eslint.config.js:
//   import { nextApp } from '@oes/config/eslint';
//   export default nextApp();
import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const ignores = {
  ignores: [
    '**/node_modules/**',
    '**/.next/**',
    '**/dist/**',
    '**/coverage/**',
    '**/public/mockServiceWorker.js',
    '**/next-env.d.ts',
  ],
};

/** Raw hex colours are banned outside the design tokens (AGENTS.md design system rules). */
const noRawHex = {
  selector: 'Literal[value=/#(?:[0-9a-fA-F]{3}){1,2}(?:[0-9a-fA-F]{2})?\\b/]',
  message: 'Use a design token (CSS variable or Tailwind token), never a raw hex colour.',
};

function base() {
  return tseslint.config(ignores, js.configs.recommended, ...tseslint.configs.recommended, {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-restricted-syntax': ['error', noRawHex],
    },
  });
}

/** Library packages (contracts, mocks). */
export function library() {
  return base();
}

/** React libraries (ui). */
export function reactLibrary() {
  return tseslint.config(...base(), {
    files: ['**/*.tsx', '**/*.ts'],
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.strict.rules,
    },
  });
}

/**
 * Next.js apps. Mocks may only be loaded by the development bootstrap in src/mocks/,
 * and apps never import server-side data packages.
 */
export function nextApp() {
  return tseslint.config(
    ...reactLibrary(),
    {
      files: ['**/*.tsx', '**/*.ts'],
      plugins: { '@next/next': nextPlugin },
      rules: {
        ...nextPlugin.configs.recommended.rules,
        ...nextPlugin.configs['core-web-vitals'].rules,
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: ['@oes/mocks', '@oes/mocks/*'],
                message: 'Mocks are loaded only by src/mocks/enable-mocking.ts (development only).',
              },
              {
                group: ['@oes/db', '@oes/db/*', 'ioredis', 'redis', '@prisma/*'],
                message: 'Frontends never talk to the database or Redis (ADR-032).',
              },
            ],
          },
        ],
      },
    },
    {
      // The development bootstrap, and tests, which run against the mock API.
      files: ['src/mocks/**', '**/*.test.ts', '**/*.test.tsx', 'vitest.setup.ts'],
      rules: { 'no-restricted-imports': 'off' },
    },
  );
}
