import { expect, test } from '@playwright/test';
import { navLabels, signIn, STUDENT } from './support';

test('a student signs in with a username and sees the student navigation', async ({ page }) => {
  await signIn(page, 's-104233.greenfield', { portal: STUDENT });
  await expect(page).toHaveURL(/\/i\/greenfield$/);
  await expect(page.getByRole('heading', { name: 'Hello, Faith', level: 1 })).toBeVisible();
  expect(await navLabels(page)).toEqual([
    'Home',
    'My Exams',
    'Results',
    'Notifications',
    'Profile',
  ]);
  await page.getByRole('link', { name: 'Results' }).first().click();
  await expect(page).toHaveURL(/\/i\/greenfield\/results$/);
  await expect(page.getByRole('link', { name: 'Results' }).first()).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('staff are sent to the Management Portal', async ({ page }) => {
  await page.goto(`${STUDENT}/login`);
  await page.getByLabel('Email or username').fill('j.njoroge@greenfield.example');
  await page.getByLabel('Password').fill('Classic-Exam-2026'); // gitleaks:allow public synthetic dev password
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('form', { name: 'Sign in' }).getByRole('alert')).toContainText(
    'Management Portal',
  );
});

test('a teacher who also studies sees only their student institution', async ({ page }) => {
  await signIn(page, 'e.nakato@highland.example', { portal: STUDENT });
  await expect(page).toHaveURL(/\/i\/highland$/);
  await page.goto(`${STUDENT}/i/greenfield`);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});
