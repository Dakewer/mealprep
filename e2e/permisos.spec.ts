import { expect, test } from '@playwright/test';
import { getE2EConfig, loginViaApi, seedAuthInContext } from './helpers/e2e-env';

/** No crea registros: solo revisa lo que puede ver un usuario sin rol `admin`. */
test.describe('Flujo E2E 3 — Permisos de un usuario sin rol admin', () => {
  const config = getE2EConfig();

  test.beforeEach(async ({ context, request }) => {
    const session = await loginViaApi(request, config);
    expect(session.user.role, 'E2E_USER_EMAIL debe ser una cuenta con rol user').toBe('user');
    await seedAuthInContext(context, session);
  });

  test('no ve la acción de administrar usuarios', async ({ page }) => {
    await page.goto('/dashboard');
    // Primero se espera la barra privada, para que la ausencia del enlace sea significativa.
    await expect(page.getByRole('link', { name: 'Dashboard', exact: true })).toBeVisible();
    await expect(page.locator('a[href="/admin/usuarios"]')).toHaveCount(0);
  });

  test('la ruta restringida muestra la vista de acceso denegado', async ({ page }) => {
    await page.goto('/admin/usuarios');
    await expect(page).toHaveURL(url => url.pathname === '/403');
    await expect(page.getByRole('heading', { level: 1, name: 'Acceso denegado' })).toBeVisible();
  });
});
