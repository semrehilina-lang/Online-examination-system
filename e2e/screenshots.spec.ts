import { expect, type Page, test } from '@playwright/test';
import {
  expectNoHorizontalOverflow,
  MANAGEMENT,
  PLAYER,
  setTheme,
  signIn,
  STUDENT,
} from './support';

/**
 * Responsive check and screenshots of the main screens at 375, 768, 1366 and 1920 px, in both
 * themes. Images go to e2e/.screenshots (git-ignored).
 */
const widths = [375, 768, 1366, 1920] as const;
const themes = ['light', 'dark'] as const;

async function shoot(page: Page, name: string, width: number, theme: string) {
  await expectNoHorizontalOverflow(page);
  await page.screenshot({
    path: `e2e/.screenshots/${name}-${width}-${theme}.png`,
    fullPage: true,
    animations: 'disabled',
  });
}

for (const theme of themes) {
  for (const width of widths) {
    test(`main screens at ${width}px, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });

      await page.goto(`${MANAGEMENT}/login`);
      await setTheme(page, theme);
      await page.reload();
      await page.getByLabel('Email or username').waitFor();
      await shoot(page, 'management-login', width, theme);

      await signIn(page, 'admin@greenfield.example', { mfa: true });
      await expect(
        page.getByRole('heading', { name: 'Greenfield Secondary School', level: 1 }),
      ).toBeVisible();
      await shoot(page, 'management-admin-home', width, theme);

      await page.goto(`${MANAGEMENT}/i/greenfield/people`);
      await expect(page.getByRole('heading', { name: 'Built in stage F3' })).toBeVisible();
      await shoot(page, 'management-planned-section', width, theme);

      await page.goto(`${STUDENT}/login`);
      await setTheme(page, theme);
      await signIn(page, 'brian.ochieng@greenfield.example', { portal: STUDENT });
      await expect(page.getByRole('heading', { name: 'Hello, Brian' })).toBeVisible();
      await shoot(page, 'student-home', width, theme);

      await page.goto(`${PLAYER}/`);
      await setTheme(page, theme);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Exam Player', level: 1 })).toBeVisible();
      await shoot(page, 'exam-player-entry', width, theme);

      await page.goto(`${PLAYER}/design-system/player`);
      await expect(page.getByRole('timer')).toBeVisible();
      await shoot(page, 'exam-player-layout', width, theme);
    });
  }

  test(`platform home and design system, ${theme}`, async ({ page }) => {
    await page.goto(`${MANAGEMENT}/login`);
    await setTheme(page, theme);
    await signIn(page, 'superadmin@platform.example', { mfa: true });
    await expect(page.getByRole('heading', { name: 'Platform overview' })).toBeVisible();
    await shoot(page, 'management-platform-home', 1366, theme);

    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(`${MANAGEMENT}/design-system`);
    await expect(page.getByRole('region', { name: 'Dark theme' })).toBeVisible();
    await shoot(page, 'design-system', 1920, theme);
  });
}

test('the sidebar becomes a drawer on small screens', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, 'j.njoroge@greenfield.example');
  await expect(page).toHaveURL(/\/i\/greenfield$/);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('link', { name: 'Grading' }).click();
  await expect(page).toHaveURL(/\/i\/greenfield\/grading$/);
  await expect(drawer).toBeHidden();
});
