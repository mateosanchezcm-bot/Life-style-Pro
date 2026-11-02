import { expect, test } from '@playwright/test';

const ownerEmail = process.env.E2E_OWNER_EMAIL;
const ownerPassword = process.env.E2E_OWNER_PASSWORD;
const userEmail = process.env.E2E_USER_EMAIL;
const userPassword = process.env.E2E_USER_PASSWORD;

test('owner can review users and configure module access', async ({ page }) => {
  test.skip(!ownerEmail || !ownerPassword, 'Set dedicated local E2E owner credentials.');
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill(ownerEmail!);
  await page.getByLabel('Contraseña').fill(ownerPassword!);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Buen día' })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Navegación principal' })
    .getByRole('link', { name: 'Usuarios' })
    .click();
  await expect(page.getByRole('heading', { name: 'Usuarios', exact: true })).toBeVisible();
  await expect(page.getByRole('cell').filter({ hasText: ownerEmail! })).toBeVisible();
  await page.getByRole('link', { name: /Módulos/ }).click();
  await expect(page.getByRole('heading', { name: 'Módulos y funciones' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Activar|Desactivar/ }).first()).toBeVisible();
});

test('ordinary user cannot open the owner console', async ({ page }) => {
  test.skip(!userEmail || !userPassword, 'Set dedicated local E2E user credentials.');
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill(userEmail!);
  await page.getByLabel('Contraseña').fill(userPassword!);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/(?:login|unauthorized)(?:\?|$)/);
  await expect(page.getByRole('heading', { name: 'Buen día' })).toHaveCount(0);
});
