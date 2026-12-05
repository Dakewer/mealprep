import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';

// Carga .env.e2e si existe localmente (en CI se leen directamente del entorno).
const envFile = path.resolve(__dirname, '.env.e2e');
if (fs.existsSync(envFile)) {
  dotenv.config({ path: envFile, quiet: true });
}

const baseURL = process.env['E2E_BASE_URL'] || 'http://localhost:4200';
const isLocalFrontend = /^https?:\/\/(localhost|127\.0\.0\.1):4200\/?$/i.test(baseURL);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 2 : 0,
  // Ejecución secuencial para evitar condiciones de carrera sobre api/db.json.
  workers: 1,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    locale: 'es-MX',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: isLocalFrontend
    ? {
        command: 'npm start',
        url: baseURL,
        reuseExistingServer: true,
        timeout: 120_000,
      }
    : undefined,
});
