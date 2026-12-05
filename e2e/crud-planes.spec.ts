import { expect, test } from '@playwright/test';
import {
  cleanupPlansViaApi,
  getE2EConfig,
  loginViaApi,
} from './helpers/e2e-env';

test.describe('Flujo E2E 1 — CRUD completo de planes contra la API real', () => {
  const config = getE2EConfig();
  let createdPlanId: string | null = null;
  let trackedNames: string[] = [];

  test.afterEach(async ({ request }) => {
    await cleanupPlansViaApi(request, config, {
      ids: [createdPlanId],
      names: trackedNames,
    });
    createdPlanId = null;
    trackedNames = [];
  });

  test('inicia sesión por la UI, crea, consulta, edita y elimina un plan con confirmación', async ({
    page,
    request,
  }) => {
    const uniqueSuffix = Date.now();
    const planName = `Plan E2E ${uniqueSuffix}`;
    const updatedPlanName = `${planName} Editado`;
    trackedNames = [planName, updatedPlanName];

    // 1. Login por la interfaz (/auth/login)
    await page.goto('/auth/login');
    await expect(page.getByRole('heading', { name: /Bienvenido de vuelta/i })).toBeVisible();

    await page.getByLabel('Correo electrónico').fill(config.userEmail);
    await page.locator('#password').fill(config.userPassword);

    const loginResponsePromise = page.waitForResponse(
      res => res.url().endsWith('/auth/login') && res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    const loginResponse = await loginResponsePromise;
    expect(loginResponse.status()).toBe(200);
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: /¡Hola,/i })).toBeVisible();

    // 2. Crear plan en la pestaña "Crear plan"
    await page.getByRole('tab', { name: 'Crear plan' }).click();
    await expect(page.locator('#plan-name')).toBeVisible();

    await page.locator('#plan-name').fill(planName);
    await page.locator('#plan-description').fill('Plan validado por flujo E2E contra la API real.');
    await page.locator('#ing-select').selectOption('pollo');
    await page.getByRole('button', { name: 'Añadir' }).click();

    await expect(page.locator('.items .item')).toHaveCount(1);

    const createResponsePromise = page.waitForResponse(
      res =>
        res.url() === `${config.apiUrl}/plans` &&
        res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Guardar plan' }).click();

    const createResponse = await createResponsePromise;
    expect(createResponse.status()).toBe(201);
    const createdBody = (await createResponse.json()) as { id: string; name: string };
    createdPlanId = String(createdBody.id);
    expect(createdBody.name).toBe(planName);

    // 3. Ver en la lista ("Mis planes")
    const plansTab = page.getByRole('tab', { name: 'Mis planes' });
    await expect(plansTab).toHaveAttribute('aria-selected', 'true');

    const createdCard = page.locator('li.plan', { hasText: planName });
    await expect(createdCard).toBeVisible();

    // 4. Editar abriendo /dashboard/planes/:id/editar
    await createdCard.getByRole('link', { name: `Editar plan ${planName}` }).click();
    await expect(page).toHaveURL(new RegExp(`/dashboard/planes/${createdPlanId}/editar$`));
    await expect(page.locator('#plan-name')).toHaveValue(planName);

    await page.locator('#plan-name').fill(updatedPlanName);

    const updateResponsePromise = page.waitForResponse(
      res =>
        res.url() === `${config.apiUrl}/plans/${createdPlanId}` &&
        res.request().method() === 'PUT',
    );
    await page.getByRole('button', { name: 'Guardar cambios' }).click();

    const updateResponse = await updateResponsePromise;
    expect(updateResponse.status()).toBe(200);

    // Al guardar edición navega al detalle del plan actualizado
    await expect(page).toHaveURL(new RegExp(`/dashboard/planes/${createdPlanId}$`));
    await expect(page.getByRole('heading', { level: 1, name: updatedPlanName })).toBeVisible();

    // Volver al dashboard -> Mis planes y confirmar el nombre actualizado
    await page.getByRole('link', { name: /Volver al Dashboard/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.getByRole('tab', { name: 'Mis planes' }).click();

    const updatedCard = page.locator('li.plan', { hasText: updatedPlanName });
    await expect(updatedCard).toBeVisible();

    // 5. Eliminar con confirmación en ConfirmModalComponent
    await updatedCard.getByRole('button', { name: `Eliminar plan ${updatedPlanName}` }).click();

    const confirmDialog = page.locator('dialog[open]');
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText(updatedPlanName);

    const deleteResponsePromise = page.waitForResponse(
      res =>
        res.url() === `${config.apiUrl}/plans/${createdPlanId}` &&
        res.request().method() === 'DELETE',
    );
    await confirmDialog.getByRole('button', { name: 'Eliminar definitivamente' }).click();

    const deleteResponse = await deleteResponsePromise;
    expect(deleteResponse.ok()).toBe(true);

    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.locator('li.plan', { hasText: updatedPlanName })).toHaveCount(0);

    // Verificar directamente en la API real que el plan ya no existe (404)
    const session = await loginViaApi(request, config);
    const verifyDeleted = await request.get(`${config.apiUrl}/plans/${createdPlanId}`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    expect(verifyDeleted.status()).toBe(404);
    createdPlanId = null;
  });
});
