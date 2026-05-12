import { test, expect } from '@playwright/test';

// Drives the login + MFA verify flow end-to-end. This test expects the
// backend to be running with the seeded admin user and a TOTP secret known
// to the test harness via the `MDM_TEST_TOTP` env variable. If that secret
// is missing the test is skipped — the smoke suite still runs against the
// public surface.

test.describe('login + MFA', () => {
  const totp = process.env.MDM_TEST_TOTP;
  const email = process.env.MDM_TEST_EMAIL ?? 'admin@mdm.local';
  const password = process.env.MDM_TEST_PASSWORD ?? 'Admin123!Admin123!';

  test.skip(!totp, 'MDM_TEST_TOTP not provided — skipping live MFA flow');

  test('full login + MFA + dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('El. paštas').fill(email);
    await page.getByLabel('Slaptažodis').fill(password);
    await page.getByRole('button', { name: 'Prisijungti' }).click();

    await expect(page.getByRole('heading', { name: 'Patvirtinimas' })).toBeVisible();
    await page.getByLabel('Kodas').fill(totp!);
    await page.getByRole('button', { name: 'Patvirtinti' }).click();

    await expect(page).toHaveURL(/\/(t\/|platform|profile|$)/);
    await expect(page.getByText(/Pradžia|Dashboard/)).toBeVisible();
  });
});
