import { expect, test } from '@playwright/test';
import { MANAGEMENT, navLabels, signIn } from './support';

test('another institution, an unknown one and a section outside your role are not found', async ({
  page,
}) => {
  await signIn(page, 'admin@greenfield.example', { mfa: true });
  await expect(page).toHaveURL(/\/i\/greenfield$/);
  for (const path of [
    '/i/highland',
    '/i/no-such-place',
    '/i/riverside',
    '/i/greenfield/grading',
    '/platform',
  ]) {
    await page.goto(`${MANAGEMENT}${path}`);
    await expect(page.getByRole('heading', { name: 'Page not found' }), path).toBeVisible();
  }
});

test('the institution switcher changes institution and navigation', async ({ page }) => {
  await signIn(page, 'e.nakato@highland.example');
  await expect(page).toHaveURL(/\/i\/(highland|greenfield)$/);
  await page.goto(`${MANAGEMENT}/i/highland`);
  await expect(page.getByRole('heading', { name: 'Highland University', level: 1 })).toBeVisible();
  expect(await navLabels(page)).toEqual([
    'My Courses',
    'Question Banks',
    'Exams',
    'Monitoring',
    'Grading',
    'Results',
    'Reports',
  ]);

  await page
    .getByRole('button', { name: /Switch institution\. Current: Highland University/ })
    .click();
  const suspended = page.getByRole('menuitem', { name: /Summit Institute/ });
  await expect(suspended).toHaveAttribute('aria-disabled', 'true');
  await expect(suspended).toContainText('suspended');
  await page.getByRole('menuitem', { name: /Greenfield Secondary School/ }).click();
  await expect(page).toHaveURL(/\/i\/greenfield$/);
  await expect(
    page.getByRole('heading', { name: 'Greenfield Secondary School', level: 1 }),
  ).toBeVisible();

  // The last institution is remembered for the next visit to the home page.
  await page.goto(`${MANAGEMENT}/`);
  await expect(page).toHaveURL(/\/i\/greenfield$/);
});

test('a Super Admin has no tenant access by role alone', async ({ page }) => {
  await signIn(page, 'superadmin@platform.example', { mfa: true });
  await expect(page).toHaveURL(/\/platform$/);
  await page.goto(`${MANAGEMENT}/i/greenfield`);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});
