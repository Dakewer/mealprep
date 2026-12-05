import { BrowserContext, expect, test } from '@playwright/test';
import {
  cleanupPlansViaApi,
  createPlanViaApi,
  getE2EConfig,
  loginViaApi,
  seedAuthInContext,
} from './helpers/e2e-env';

/** Imagen PNG válida de 1x1 píxel (firma 89 50 4E 47 0D 0A 1A 0A aceptada por api/files.cjs). */
const VALID_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('Flujo E2E 4 — Archivos adjuntos y tiempo real contra la API real', () => {
  const config = getE2EConfig();
  let trackedIds: string[] = [];
  let trackedNames: string[] = [];

  test.afterEach(async ({ request }) => {
    await cleanupPlansViaApi(request, config, {
      ids: trackedIds,
      names: trackedNames,
    });
    trackedIds = [];
    trackedNames = [];
  });

  test('sube una imagen PNG, la visualiza en la galería, la descarga y la elimina con confirmación', async ({
    context,
    page,
    request,
  }) => {
    const planName = `Plan Archivo E2E ${Date.now()}`;
    const fileName = `platillo-e2e-${Date.now()}.png`;
    trackedNames.push(planName);

    // Autenticación rápida por API + creación del plan temporal
    const session = await loginViaApi(request, config);
    const plan = await createPlanViaApi(request, config, session.token, planName);
    trackedIds.push(String(plan.id));

    await seedAuthInContext(context, session);

    // Entrar al detalle del plan
    await page.goto(`/dashboard/planes/${plan.id}`);
    await expect(page.getByRole('heading', { level: 1, name: planName })).toBeVisible();
    await expect(page.getByTestId('connection-status-badge')).toContainText('Conectado');
    await expect(page.getByTestId('attachments-empty')).toBeVisible();

    // Seleccionar imagen PNG válida en <app-file-uploader>
    const uploader = page.locator('app-file-uploader');
    await uploader.locator('input[type="file"]').setInputFiles({
      name: fileName,
      mimeType: 'image/png',
      buffer: VALID_PNG_BUFFER,
    });

    await expect(uploader.locator('.uploader__preview-img')).toBeVisible();
    await expect(uploader.locator('.uploader__file-name')).toContainText(fileName);

    // Subir archivo contra POST /plans/:id/files
    const uploadResponsePromise = page.waitForResponse(
      res =>
        res.url() === `${config.apiUrl}/plans/${plan.id}/files` &&
        res.request().method() === 'POST',
    );
    await uploader.getByRole('button', { name: 'Subir archivo' }).click();

    const uploadResponse = await uploadResponsePromise;
    expect(uploadResponse.status()).toBe(201);

    // Verificar que aparece en la galería de adjuntos
    const attachmentCard = page.getByTestId('attachment-item').filter({ hasText: fileName });
    await expect(attachmentCard).toBeVisible();
    await expect(attachmentCard.getByTestId('attachment-image-thumb')).toBeVisible();
    await expect(attachmentCard.getByTestId('attachment-meta')).toContainText('PNG');

    // Verificar que se puede descargar con token desde la API real
    const downloadResponsePromise = page.waitForResponse(
      res =>
        res.url().includes(`/plans/${plan.id}/files/`) &&
        res.request().method() === 'GET',
    );
    const downloadEventPromise = page.waitForEvent('download');
    await attachmentCard.getByTestId('download-attachment-btn').click();

    const [downloadResponse, download] = await Promise.all([
      downloadResponsePromise,
      downloadEventPromise,
    ]);
    expect(downloadResponse.status()).toBe(200);
    expect(downloadResponse.headers()['content-type']).toContain('image/png');
    expect(download.suggestedFilename()).toBe(fileName);

    // Eliminar archivo con confirmación en ConfirmModalComponent
    await attachmentCard.getByTestId('delete-attachment-btn').click();

    const confirmDialog = page.locator('dialog[open]');
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText(fileName);

    const deleteFileResponsePromise = page.waitForResponse(
      res =>
        res.url().includes(`/plans/${plan.id}/files/`) &&
        res.request().method() === 'DELETE',
    );
    await confirmDialog.getByRole('button', { name: 'Sí, eliminar archivo' }).click();

    const deleteFileResponse = await deleteFileResponsePromise;
    expect(deleteFileResponse.ok()).toBe(true);

    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.getByTestId('attachment-item').filter({ hasText: fileName })).toHaveCount(0);
    await expect(page.getByTestId('attachments-empty')).toBeVisible();
  });

  test('sincroniza en tiempo real un plan creado en la ventana 1 hacia la ventana 2 sin recargar', async ({
    browser,
    request,
  }) => {
    const realtimePlanName = `Plan Tiempo Real E2E ${Date.now()}`;
    trackedNames.push(realtimePlanName);

    const session = await loginViaApi(request, config);

    let context1: BrowserContext | null = null;
    let context2: BrowserContext | null = null;

    try {
      context1 = await browser.newContext();
      context2 = await browser.newContext();

      await seedAuthInContext(context1, session);
      await seedAuthInContext(context2, session);

      const page1 = await context1.newPage();
      const page2 = await context2.newPage();

      // Abrir el dashboard en ambas ventanas simultáneamente y esperar conexión WebSocket
      await Promise.all([page1.goto('/dashboard'), page2.goto('/dashboard')]);
      await Promise.all([
        expect(page1.getByTestId('connection-status-badge')).toContainText('Conectado'),
        expect(page2.getByTestId('connection-status-badge')).toContainText('Conectado'),
      ]);

      // Ventana 2 se queda observando "Mis planes" sin recargar
      await page2.getByRole('tab', { name: 'Mis planes' }).click();
      await expect(page2.getByRole('heading', { name: 'Mis planes' })).toBeVisible();
      await expect(page2.locator('li.plan', { hasText: realtimePlanName })).toHaveCount(0);

      // Ventana 1 crea el plan desde la interfaz
      await page1.getByRole('tab', { name: 'Crear plan' }).click();
      await page1.locator('#plan-name').fill(realtimePlanName);
      await page1.locator('#ing-select').selectOption('pollo');
      await page1.getByRole('button', { name: 'Añadir' }).click();

      const createResponsePromise = page1.waitForResponse(
        res =>
          res.url() === `${config.apiUrl}/plans` &&
          res.request().method() === 'POST',
      );
      await page1.getByRole('button', { name: 'Guardar plan' }).click();

      const createResponse = await createResponsePromise;
      expect(createResponse.status()).toBe(201);
      const created = (await createResponse.json()) as { id: string };
      trackedIds.push(String(created.id));

      // Ventana 2 recibe el evento plan:created por WebSocket y pinta la tarjeta sin recargar
      await expect(page2.locator('li.plan', { hasText: realtimePlanName })).toBeVisible();
    } finally {
      await Promise.all([context1?.close(), context2?.close()]);
    }
  });
});
