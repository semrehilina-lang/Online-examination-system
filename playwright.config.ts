import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end journeys against the three apps on their development servers with the mock API
 * (ADR-035). `pnpm test:e2e` starts the servers when they are not already running.
 */
const mocked = { NEXT_PUBLIC_API_MOCKING: 'enabled' };

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.results',
  globalSetup: './e2e/warm-up.ts',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: true,
  workers: 2,
  retries: 0,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1366, height: 900 },
    navigationTimeout: 90_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'pnpm --filter @oes/management dev',
      url: 'http://localhost:3000/login',
      env: mocked,
      reuseExistingServer: true,
      timeout: 180_000,
    },
    {
      command: 'pnpm --filter @oes/student dev',
      url: 'http://localhost:3001/login',
      env: mocked,
      reuseExistingServer: true,
      timeout: 180_000,
    },
    {
      command: 'pnpm --filter @oes/exam-player dev',
      url: 'http://localhost:3002/',
      reuseExistingServer: true,
      timeout: 180_000,
    },
  ],
});
