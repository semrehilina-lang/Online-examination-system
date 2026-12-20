import { expect, test } from '@playwright/test';
import { expectNoAxeViolations, MANAGEMENT, PLAYER, setTheme, signIn, STUDENT } from './support';

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    test('management sign-in, MFA step and home pass axe', async ({ page }) => {
      await page.goto(`${MANAGEMENT}/login`);
      await setTheme(page, theme);
      await page.reload();
      await page.getByLabel('Email or username').waitFor();
      await expectNoAxeViolations(page, 'management login');
      await page.getByLabel('Email or username').fill('admin@greenfield.example');
      await page.getByLabel('Password').fill('Classic-Exam-2026'); // gitleaks:allow public synthetic dev password
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.getByLabel('Verification code').waitFor();
      await expectNoAxeViolations(page, 'management MFA');
      await page.getByLabel('Verification code').fill('246810');
      await page.getByRole('button', { name: 'Verify' }).click();
      await expect(
        page.getByRole('heading', { name: 'Greenfield Secondary School', level: 1 }),
      ).toBeVisible();
      await expectNoAxeViolations(page, 'management institution home');
      await page.getByRole('link', { name: 'People' }).first().click();
      await expect(page.getByRole('heading', { name: 'Built in stage F3' })).toBeVisible();
      await expectNoAxeViolations(page, 'management planned section');
      await page.goto(`${MANAGEMENT}/i/highland`);
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      await expectNoAxeViolations(page, 'management not found');
    });

    test('platform home passes axe', async ({ page }) => {
      await page.goto(`${MANAGEMENT}/login`);
      await setTheme(page, theme);
      await signIn(page, 'superadmin@platform.example', { mfa: true });
      await expect(page.getByRole('heading', { name: 'Platform overview' })).toBeVisible();
      await expectNoAxeViolations(page, 'platform home');
    });

    test('student sign-in and home pass axe', async ({ page }) => {
      await page.goto(`${STUDENT}/login`);
      await setTheme(page, theme);
      await page.reload();
      await page.getByLabel('Email or username').waitFor();
      await expectNoAxeViolations(page, 'student login');
      await signIn(page, 'abel.girma@highland.example', { portal: STUDENT });
      await expect(page.getByRole('heading', { name: 'Hello, Abel' })).toBeVisible();
      await expectNoAxeViolations(page, 'student home');
    });

    test('exam player pages pass axe', async ({ page }) => {
      await page.goto(`${PLAYER}/`);
      await setTheme(page, theme);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Exam Player', level: 1 })).toBeVisible();
      await expectNoAxeViolations(page, 'exam player entry');
      await page.goto(`${PLAYER}/design-system/player`);
      await expect(page.getByRole('heading', { name: /Form 3 Mathematics/ })).toBeVisible();
      await expectNoAxeViolations(page, 'exam player layout');
    });

    test('design-system pages pass axe', async ({ page }) => {
      for (const origin of [MANAGEMENT, STUDENT, PLAYER]) {
        await page.goto(`${origin}/design-system`);
        await setTheme(page, theme);
        await page.reload();
        await expect(page.getByRole('region', { name: 'Dark theme' })).toBeVisible();
        await expectNoAxeViolations(page, `${origin}/design-system`);
      }
    });
  });
}

test('the exam timer turns warning, then danger, and announces it', async ({ page }) => {
  await page.clock.install();
  await page.goto(`${PLAYER}/design-system/player`);
  const timer = page.getByRole('timer');
  await expect(timer).toBeVisible();
  await expect(timer).toHaveAttribute('data-tone', 'neutral');
  await page.clock.runFor(61_000);
  await expect(timer).toHaveAttribute('data-tone', 'warning');
  await page.clock.runFor(4 * 60_000);
  await expect(timer).toHaveAttribute('data-tone', 'danger');
  await expect(page.getByText('One minute remaining')).toBeAttached();
});
