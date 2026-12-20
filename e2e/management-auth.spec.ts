import { expect, test } from '@playwright/test';
import { MANAGEMENT, navLabels, signIn } from './support';

/** ROLE_PERMISSION_MATRIX.md section 9. */
const expectations = [
  {
    who: 'Super Admin',
    identifier: 'superadmin@platform.example',
    mfa: true,
    url: /\/platform$/,
    nav: [
      'Overview',
      'Applications',
      'Institutions',
      'Plans',
      'Subscriptions',
      'Platform Admins',
      'Support Requests',
      'Audit',
      'Analytics',
    ],
  },
  {
    who: 'Platform Support',
    identifier: 'support@platform.example',
    mfa: true,
    url: /\/platform$/,
    nav: ['Overview', 'Institutions', 'Support Requests', 'Audit', 'Analytics'],
  },
  {
    who: 'Institution Admin (school)',
    identifier: 'admin@greenfield.example',
    mfa: true,
    url: /\/i\/greenfield$/,
    nav: [
      'Dashboard',
      'People',
      'Academic Structure',
      'Courses & Offerings',
      'Question Banks',
      'Exams',
      'Monitoring',
      'Results',
      'Reports',
      'Audit',
      'Settings',
      'Subscription',
    ],
  },
  {
    who: 'Institution Admin (university)',
    identifier: 'admin@highland.example',
    mfa: true,
    url: /\/i\/highland$/,
    nav: [
      'Dashboard',
      'People',
      'Academic Structure',
      'Courses & Offerings',
      'Question Banks',
      'Exams',
      'Monitoring',
      'Results',
      'Reports',
      'Audit',
      'Settings',
      'Subscription',
    ],
  },
  {
    who: 'Institution Staff',
    identifier: 'registrar@greenfield.example',
    mfa: false,
    url: /\/i\/greenfield$/,
    nav: [
      'Dashboard',
      'People',
      'Academic Structure',
      'Courses & Offerings',
      'Exams',
      'Monitoring',
      'Results',
      'Reports',
    ],
  },
  {
    who: 'Teacher',
    identifier: 'j.njoroge@greenfield.example',
    mfa: false,
    url: /\/i\/greenfield$/,
    nav: ['My Courses', 'Question Banks', 'Exams', 'Monitoring', 'Grading', 'Results', 'Reports'],
  },
  {
    who: 'Lecturer',
    identifier: 's.kimani@highland.example',
    mfa: false,
    url: /\/i\/highland$/,
    nav: ['My Courses', 'Question Banks', 'Exams', 'Monitoring', 'Grading', 'Results', 'Reports'],
  },
  {
    who: 'Exam Supervisor',
    identifier: 'm.wanjiru@greenfield.example',
    mfa: false,
    url: /\/i\/greenfield$/,
    nav: ["Today's Sittings", 'Monitoring'],
  },
];

for (const role of expectations) {
  test(`${role.who} signs in and sees their navigation`, async ({ page }) => {
    await signIn(page, role.identifier, { mfa: role.mfa });
    await expect(page).toHaveURL(role.url);
    expect(await navLabels(page)).toEqual(role.nav);
  });
}

test('wrong password, a student and a disabled account are refused', async ({ page }) => {
  await page.goto(`${MANAGEMENT}/login`);
  const identifier = page.getByLabel('Email or username');
  const password = page.getByLabel('Password');
  const submit = page.getByRole('button', { name: 'Sign in' });

  await identifier.fill('j.njoroge@greenfield.example');
  await password.fill('not-the-password');
  await submit.click();
  await expect(page.getByRole('form', { name: 'Sign in' }).getByRole('alert')).toContainText(
    'is not correct',
  );
  await expect(password).toHaveValue('');

  await identifier.fill('abel.girma@highland.example');
  await password.fill('Classic-Exam-2026'); // gitleaks:allow public synthetic dev password
  await submit.click();
  await expect(page.getByRole('form', { name: 'Sign in' }).getByRole('alert')).toContainText(
    'cannot use the Management Portal',
  );

  await identifier.fill('former.staff@greenfield.example');
  await password.fill('Classic-Exam-2026'); // gitleaks:allow public synthetic dev password
  await submit.click();
  await expect(page.getByRole('form', { name: 'Sign in' }).getByRole('alert')).toContainText(
    'disabled',
  );
});

test('a protected page sends you to sign in and back again', async ({ page }) => {
  await page.goto(`${MANAGEMENT}/i/greenfield/exams`);
  await expect(page).toHaveURL(/\/login\?next=%2Fi%2Fgreenfield%2Fexams$/);
  await page.getByLabel('Email or username').fill('j.njoroge@greenfield.example');
  await page.getByLabel('Password').fill('Classic-Exam-2026'); // gitleaks:allow public synthetic dev password
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/i\/greenfield\/exams$/);
  await expect(page.getByRole('heading', { name: 'Exams', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Built in stage F4' })).toBeVisible();
});

test('signing out ends the session', async ({ page }) => {
  await signIn(page, 'j.njoroge@greenfield.example');
  await expect(page).toHaveURL(/\/i\/greenfield$/);
  await page.getByRole('button', { name: /Account menu for Joseph Njoroge/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(`${MANAGEMENT}/i/greenfield`);
  await expect(page).toHaveURL(/\/login\?next=/);
});
