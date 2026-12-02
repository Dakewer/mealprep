import fs from 'node:fs';
import path from 'node:path';
import { APIRequestContext, BrowserContext } from '@playwright/test';
import dotenv from 'dotenv';

const envPath = path.resolve(__dirname, '../../.env.e2e');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, quiet: true });
}

export interface E2EConfig {
  baseUrl: string;
  apiUrl: string;
  userEmail: string;
  userPassword: string;
}

export interface ApiAuthSession {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: 'admin' | 'user';
    avatarInitials?: string;
  };
}

export interface ApiPlan {
  id: string;
  name: string;
  description?: string;
  ownerId?: string;
}

/** Lee y valida las variables de entorno requeridas para los flujos E2E contra la API real. */
export function getE2EConfig(): E2EConfig {
  const baseUrl = (process.env['E2E_BASE_URL'] || 'http://localhost:4200').replace(/\/$/, '');
  const apiUrl = (process.env['E2E_API_URL'] || 'http://localhost:3000').replace(/\/$/, '');
  const userEmail = process.env['E2E_USER_EMAIL']?.trim() || '';
  const userPassword = process.env['E2E_USER_PASSWORD'] || '';

  if (!userEmail || !userPassword) {
    throw new Error(
      'Faltan credenciales E2E. Configura E2E_USER_EMAIL y E2E_USER_PASSWORD en .env.e2e (a partir de .env.e2e.example) o en el entorno.',
    );
  }

  return { baseUrl, apiUrl, userEmail, userPassword };
}

/** Inicia sesión directamente contra POST /auth/login para preparación y limpieza de datos. */
export async function loginViaApi(
  request: APIRequestContext,
  config: E2EConfig,
): Promise<ApiAuthSession> {
  const res = await request.post(`${config.apiUrl}/auth/login`, {
    data: { email: config.userEmail, password: config.userPassword },
  });

  if (!res.ok()) {
    throw new Error(
      `No se pudo autenticar contra la API (${config.apiUrl}/auth/login): HTTP ${res.status()} ${await res.text()}`,
    );
  }

  return (await res.json()) as ApiAuthSession;
}

/** Inyecta la sesión JWT en localStorage antes de navegar, equivalente a storageState. */
export async function seedAuthInContext(
  context: BrowserContext,
  session: ApiAuthSession,
): Promise<void> {
  await context.addInitScript(
    ({ token, user }) => {
      localStorage.setItem('deficcitto_token', token);
      localStorage.setItem('deficcitto_user', JSON.stringify(user));
    },
    { token: session.token, user: session.user },
  );
}

/** Crea un plan de prueba directamente en la API real y devuelve el registro creado. */
export async function createPlanViaApi(
  request: APIRequestContext,
  config: E2EConfig,
  token: string,
  name: string,
  description = 'Plan temporal generado por prueba E2E.',
): Promise<ApiPlan> {
  const res = await request.post(`${config.apiUrl}/plans`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      name,
      description,
      macroGoals: { calories: 248, protein: 46.5, carbs: 0, fat: 5.4 },
      items: [{ ingredientId: 'pollo', grams: 150 }],
      createdAt: new Date().toISOString(),
      isFavorite: false,
      tags: ['maintenance'],
    },
  });

  if (!res.ok()) {
    throw new Error(`No se pudo crear plan vía API: HTTP ${res.status()} ${await res.text()}`);
  }

  return (await res.json()) as ApiPlan;
}

/**
 * Elimina de forma idempotente cualquier plan sobrante por ID o por coincidencia de nombre,
 * asegurando que las pruebas puedan repetirse en cualquier orden sin dejar basura.
 */
export async function cleanupPlansViaApi(
  request: APIRequestContext,
  config: E2EConfig,
  options: { ids?: readonly (string | null | undefined)[]; names?: readonly string[] },
): Promise<void> {
  const idsToDelete = new Set<string>(
    (options.ids ?? []).filter((id): id is string => Boolean(id)),
  );
  const namesToMatch = new Set<string>(
    (options.names ?? []).map(n => n.trim().toLowerCase()).filter(Boolean),
  );

  if (idsToDelete.size === 0 && namesToMatch.size === 0) {
    return;
  }

  const session = await loginViaApi(request, config);
  const headers = { Authorization: `Bearer ${session.token}` };

  if (namesToMatch.size > 0) {
    const listRes = await request.get(`${config.apiUrl}/plans`, { headers });
    if (listRes.ok()) {
      const plans = (await listRes.json()) as ApiPlan[];
      for (const plan of plans) {
        if (namesToMatch.has(plan.name.trim().toLowerCase())) {
          idsToDelete.add(String(plan.id));
        }
      }
    }
  }

  for (const id of idsToDelete) {
    const delRes = await request.delete(`${config.apiUrl}/plans/${encodeURIComponent(id)}`, {
      headers,
    });
    // 200/204 = eliminado, 404 = ya fue eliminado durante la prueba
    if (!delRes.ok() && delRes.status() !== 404) {
      throw new Error(`Error al limpiar plan ${id} en la API: HTTP ${delRes.status()}`);
    }
  }
}
