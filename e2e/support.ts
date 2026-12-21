import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const MANAGEMENT = 'http://localhost:3000';
export const STUDENT = 'http://localhost:3001';
export const PLAYER = 'http://localhost:3002';

/** Public, synthetic development credentials (packages/mocks/README.md). */
export const DEV_PASSWORD = 'Classic-Exam-2026'; // gitleaks:allow public synthetic dev password
export const DEV_TOTP_CODE = '246810';

export async function signIn(
  page: Page,
  identifier: string,
  { portal = MANAGEMENT, mfa = false, path = '/login' } = {},
) {
  await page.goto(`${portal}${path}`);
  await page.getByLabel('Email or username').fill(identifier);
  await page.getByLabel('Password').fill(DEV_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  if (mfa) {
    await page.getByLabel('Verification code').fill(DEV_TOTP_CODE);
    await page.getByRole('button', { name: 'Verify' }).click();
  }
}

/** Labels of the visible main navigation (sidebar on desktop, tabs in the Student Portal). */
export async function navLabels(page: Page): Promise<string[]> {
  const nav = page.getByRole('navigation', { name: 'Main navigation' }).first();
  await expect(nav.getByRole('link').first()).toBeVisible();
  return (await nav.getByRole('link').allInnerTexts()).map((t) => t.trim());
}

export async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.evaluate((t) => window.localStorage.setItem('oes-theme', t), theme);
}

/** WCAG 2.2 AA axe scan, colour contrast included. */
export async function expectNoAxeViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const summary = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes
        .map((n) => n.target.join(' '))
        .slice(0, 5)
        .join(' | ')}`,
  );
  expect(summary, `axe violations on ${label}`).toEqual([]);
}

/** No horizontal scrolling at the current viewport width. */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}
