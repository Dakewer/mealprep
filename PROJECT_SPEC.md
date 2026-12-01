# PROJECT_SPEC — Deficcitto (MealPrep) · Proyecto de Pruebas de Software

Este documento es el contrato de trabajo para los 5 integrantes del equipo (**Kat, Emma, David, Jorge y Cacho**) sobre el fork de `Dakewer/mealprep`.

---

## 1. Arquitectura y Stack

- **Aplicacion web (Frontend):** Angular 22 (componentes standalone, signals, formularios reactivos) en `src/` (`http://localhost:4200`).
- **API REST + WebSocket (Backend):** Express 4 + `json-server` + JWT (`jsonwebtoken`) + `bcryptjs` + `multer` + `ws` en `api/` (`http://localhost:3000` / `ws://localhost:3000`).
- **Pruebas unitarias:** Vitest (`@angular/build:unit-test` + `@vitest/coverage-v8`) para `src/app/**/*.spec.ts`, y `pytest` para `tests/unit/`.
- **Pruebas de integracion:** Python (`pytest` + `requests` + `websocket-client`) en `tests/integration/` contra la API real `node api/server.cjs`.
- **Pruebas de sistema (E2E):** Python (`behave` + `selenium` + Page Object Model) en `tests/e2e/`.
- **Analisis estatico:** ESLint (`api/*.cjs`), TypeScript (`tsc --noEmit`), y Pylint (`scripts/` y `tests/`) + `.pre-commit-config.yaml`.
- **CI/CD y Cobertura:** GitHub Actions (`.github/workflows/ci.yml` y `.github/workflows/e2e.yml`) con bloqueo automatico si disminuye cualquier metrica de cobertura (`scripts/check_coverage.py`).

---

## 2. Reparto de Carpetas (para evitar conflictos de merge)

| Integrante | Responsabilidad principal | Carpetas / archivos asignados | Revisa PRs de |
| :--- | :--- | :--- | :--- |
| **Cacho** | DevOps, Linters, GitHub Actions y Cobertura | `.github/`, `eslint.config.mjs`, `.pylintrc`, `.pre-commit-config.yaml`, `scripts/`, `tests/unit/test_check_coverage.py`, `requirements.txt`, `pytest.ini`, `behave.ini`, `PROJECT_SPEC.md` | **David** |
| **David** | Ampliacion de Pruebas Unitarias (subir cobertura >= 80%) | `src/app/**/*.spec.ts` (ej. `plan-list`, `plan-edit`, `plan-detail`, `register`, `notification.service`, `confirm-modal`, `macro-bars`, `dashboard`, `forbidden`, `not-found`) | **Emma** |
| **Emma** | Pruebas de Integracion en Python contra la API + capturas reales | `tests/integration/` (excepto mantener `conftest.py` compatible) y `docs/images/screenshots/` | **Jorge** |
| **Jorge** | Pruebas de Sistema con BDD (`behave`) y Selenium (POM) | `tests/e2e/features/`, `tests/e2e/pages/`, `tests/e2e/steps/`, `docs/e2e-test-report.md` | **Kat** |
| **Kat** | Documentacion completa (8 puntos rubrica), Mockups y Presentacion | `README.md`, `CONTRIBUTING.md`, `docs/images/mockups/`, `docs/presentation-outline.md` | **Cacho** |

---

## 3. Credenciales Semilla (`api/db.seed.json`)

| Correo | Contrasena | Rol | ID |
| :--- | :--- | :--- | :--- |
| `admin@deficcitto.com` | `Admin1234` | `admin` | `usr-001` |
| `carlos@deficcitto.com` | `Carlos1234` | `user` | `usr-002` |

---

## 4. Rutas y Selectores Clave del Frontend (para Selenium / Capturas)

### Rutas de la aplicacion (`src/app/app.routes.ts`)
- Publicas: `/`, `/caracteristicas`, `/como-funciona`, `/testimonios`
- Autenticacion (solo invitados): `/auth/login`, `/auth/register`
- Privadas (requieren sesion): `/dashboard`, `/dashboard/planes/:id`, `/dashboard/planes/:id/editar`
- Solo admin: `/admin/usuarios`
- Error: `/403`, `/404`

### Selectores ya existentes en las vistas
- **Login (`/auth/login`)**:
  - Email: `#email` | Error email: `#email-error`
  - Password: `#password` | Error password: `#pw-error`
  - Error API: `.auth-form__api-error`
  - Boton enviar: `button.auth-form__submit[type="submit"]`
  - Link registro: `a[routerLink="/auth/register"]` (o `.auth-form__link`)
- **Registro (`/auth/register`)**:
  - Nombre: `#reg-name`
  - Email: `#reg-email`
  - Objetivo: `#reg-objective` (`deficit`, `maintenance`, `surplus`)
  - Password: `#reg-password`
  - Confirmar password: `#reg-confirm`
  - Checkbox terminos: `input.auth-form__checkbox[type="checkbox"]`
  - Boton enviar: `button.auth-form__submit[type="submit"]`
- **Layout privado (`PrivateLayoutComponent`)**:
  - Indicador WS: `[data-testid="connection-status-badge"]`
  - Nombre de usuario: `.user-name` | Rol: `.role-pill`
  - Link admin (solo admin): `a[href="/admin/usuarios"]`
  - Boton cerrar sesion: `button.logout-btn`
- **Dashboard (`/dashboard`)**:
  - Saludo: `h1.dash-title`
  - Tabs: `#tab-resumen`, `#tab-crear`, `#tab-planes`, `#tab-compras`
- **Crear / Editar plan (`PlanBuilderComponent`)**:
  - Nombre: `#plan-name` | Error: `#plan-name-error`
  - Descripcion: `#plan-description`
  - Selector ingrediente: `#ing-select` | Boton agregar: `.add-row button`
  - Boton guardar: `button.builder__submit[type="submit"]`
- **Lista de planes (`PlanListComponent`)**:
  - Buscador: `input.search-input` | Limpiar: `button.clear-search-btn`
  - Tarjetas: `li.plan` | Nombre link: `a.plan__name-link`
  - Favorito: `button.fav` | Eliminar: `button.btn-delete`
- **Detalle de plan (`PlanDetailComponent`)**:
  - Titulo: `h1.plan-header-card__title`
  - Seccion adjuntos: `[data-testid="attachments-section"]`

---

## 5. Endpoints de la API (`http://localhost:3000`)

- `POST /auth/register` → `201` `{ token, user }` | `400` | `409`
- `POST /auth/login` → `200` `{ token, user }` | `400` | `401`
- `GET /auth/me` → `200` `user` | `401`
- `GET /users` → `200` (solo `admin`, incluye `X-Total-Count`) | `401` | `403`
- `GET /plans` (`q`, `_page`, `_limit`, `_sort`, `_order`, `isFavorite`) → `200` (`user` solo los suyos, `admin` todos) | `401`
- `GET /plans/:id`, `POST /plans`, `PUT /plans/:id`, `PATCH /plans/:id`, `DELETE /plans/:id` → `200`/`201` | `401` | `403` (plan ajeno) | `404`
- `GET /plans/:id/files`, `POST /plans/:id/files` (`multipart/form-data`, campo `file`), `GET /plans/:id/files/:fileId`, `DELETE /plans/:id/files/:fileId` → `200`/`201` | `400` | `401` | `403` | `404` | `409` | `413` | `415`
- WebSocket: `ws://localhost:3000/?token=<JWT>` (eventos: `plan:created`, `plan:updated`, `plan:deleted`, `plan:file-added`, `plan:file-removed`)

---

## 6. Comandos de Validacion Local (correr antes de abrir PR)

```bash
# 1. Analisis estatico (linters)
npm run lint:api
npm run typecheck
pylint --rcfile=.pylintrc scripts tests

# 2. Pruebas unitarias + cobertura
npm run test:ci
pytest tests/unit/

# 3. Verificacion de regresion de cobertura (contra baseline)
python scripts/check_coverage.py --base .github/coverage-baseline.json --current coverage/MealPrep/coverage-summary.json

# 4. Pruebas de integracion (con API encendida en otra terminal: npm run api)
pytest tests/integration/

# 5. Pruebas de sistema BDD + Selenium (con API en :3000 y Angular en :4200)
behave
```
