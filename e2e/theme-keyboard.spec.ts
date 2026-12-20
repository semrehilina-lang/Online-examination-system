import { expect, test } from '@playwright/test';
import { MANAGEMENT, signIn } from './support';

test('the theme choice applies at once and survives a reload', async ({ page }) => {
  await signIn(page, 'j.njoroge@greenfield.example');
  await expect(page).toHaveURL(/\/i\/greenfield$/);
  await page.getByRole('button', { name: /Change theme/ }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('button', { name: /Change theme/ }).click();
  await page.getByRole('menuitemradio', { name: 'Light' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('sign-in, MFA and navigation work with the keyboard only', async ({ page }) => {
  await page.goto(`${MANAGEMENT}/login`);
  await page.getByLabel('Email or username').waitFor();
  // From the top of the page: theme button first, then the form.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /Change theme/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email or username')).toBeFocused();
  await page.keyboard.type('admin@highland.example');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Classic-Exam-2026'); // gitleaks:allow public synthetic dev password
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Verification code')).toBeFocused();
  await page.keyboard.type('246810');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/i\/highland$/);

  // Skip link first, then into the sidebar.
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();

  // From the top of a fresh page: past the skip link into the sidebar, to "People".
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Highland University', level: 1 })).toBeVisible();
  let reached = false;
  for (let i = 0; i < 30 && !reached; i += 1) {
    await page.keyboard.press('Tab');
    reached = await page.evaluate(() => {
      const el = document.activeElement;
      return el?.closest('aside') !== null && el?.textContent?.trim() === 'People';
    });
  }
  expect(reached).toBe(true);
  // The focused item shows a visible focus outline.
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(outline).not.toBe('none');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/i\/highland\/people$/);
});
