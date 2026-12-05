import { expect, test, Page } from '@playwright/test';
import { cleanupPlansViaApi, createPlanViaApi, getE2EConfig, loginViaApi } from './helpers/e2e-env';

test.describe('Flujo E2E 2 — Sesión y redirección contra la API real', () => {
  const config = getE2EConfig();
  let planId: string | null = null;

  test.afterEach(async ({ request }) => {
    await cleanupPlansViaApi(request, config, { ids: [planId] });
    planId = null;
  });

  async function submitLogin(page: Page, password: string) {
    await page.getByLabel('Correo electrónico').fill(config.userEmail);
    await page.locator('#password').fill(password);
    const response = page.waitForResponse(
      res => res.url() === `${config.apiUrl}/auth/login` && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    return response;
  }

  test('sin sesión redirige al login y después regresa a la ruta original', async ({
    page,
    request,
  }) => {
    const planName = `Plan Sesión E2E ${Date.now()}`;
    const session = await loginViaApi(request, config);
    const plan = await createPlanViaApi(request, config, session.token, planName);
    planId = String(plan.id);
    const privatePath = `/dashboard/planes/${planId}`;

    await page.goto(privatePath);
    await expect(page).toHaveURL(url => url.pathname === '/auth/login');
    expect(new URL(page.url()).searchParams.get('returnUrl')).toBe(privatePath);

    const response = await submitLogin(page, config.userPassword);
    expect(response.status()).toBe(200);

    await expect(page).toHaveURL(url => url.pathname === privatePath);
    await expect(page.getByRole('heading', { level: 1, name: planName })).toBeVisible();
  });

  test('con credenciales inválidas muestra el mensaje de error de la API', async ({ page }) => {
    await page.goto('/auth/login');

    const response = await submitLogin(page, `${config.userPassword}-incorrecta`);
    expect(response.status()).toBe(401);
    const { message } = (await response.json()) as { message: string };
    expect(message).toBeTruthy();

    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
    await expect(page).toHaveURL(url => url.pathname === '/auth/login');
    expect(await page.evaluate(() => localStorage.getItem('deficcitto_token'))).toBeNull();
  });
});
