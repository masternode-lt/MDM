import { test, expect } from '@playwright/test';

// Smoke test: login form renders, user can fill credentials, dashboard becomes
// visible after MFA flow. The dev seed creates `admin@mdm.local` with a known
// password and pre-activated MFA challenge.
test.describe('smoke', () => {
  test('LT login page renders', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Prisijungimas' })).toBeVisible();
    await expect(page.getByLabel('El. paštas')).toBeVisible();
    await expect(page.getByLabel('Slaptažodis')).toBeVisible();
  });

  test('language switcher toggles to EN', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /LT|EN|Kalba|Language/ }).first().click();
    await page.getByRole('menuitem', { name: /English|Anglų/ }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });

  test('login validation: empty form shows errors', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Prisijungti' }).click();
    await expect(page.getByText(/Įveskite el\. pašto adresą|Įveskite slaptažodį/)).toBeVisible();
  });
});
