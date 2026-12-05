import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../config/api-base-url.token';
import { httpErrorInterceptor } from '../interceptors/http-error.interceptor';
import { NutritionPlan, PlanAttachment } from '../models/app.models';
import {
  DEFAULT_PROFILE,
  PlanService,
  extractRealtimeAttachment,
  extractRealtimeFileId,
  extractRealtimePlan,
  extractRealtimePlanId,
} from './plan.service';
import { RealtimeEventInput, RealtimeService } from './realtime.service';

const BASE = 'http://api.test';

function plan(id: string, over: Partial<NutritionPlan> = {}): NutritionPlan {
  return {
    id,
    name: `Plan ${id}`,
    macroGoals: { calories: 330, protein: 62, carbs: 0, fat: 7 },
    items: [{ ingredientId: 'pollo', grams: 200 }],
    createdAt: '2026-10-31T12:00:00.000Z',
    isFavorite: false,
    tags: ['maintenance'],
    ...over,
  };
}

const FILE: PlanAttachment = {
  id: 'f1',
  planId: '1',
  name: 'foto.png',
  mimeType: 'image/png',
  size: 10,
  url: '/uploads/foto.png',
  createdAt: '2026-11-01T10:00:00.000Z',
};

describe('Funciones que leen eventos en tiempo real', () => {
  const P = plan('1');

  it.each<[string, RealtimeEventInput]>([
    ['plan', { plan: P }],
    ['data', { data: P }],
    ['payload', { payload: P }],
    ['payload.plan', { payload: { plan: P } }],
  ])('extractRealtimePlan lee el plan desde "%s"', (_origen, event) => {
    expect(extractRealtimePlan(event)?.id).toBe('1');
  });

  it('extractRealtimePlan convierte el id numérico a texto', () => {
    const event = { data: { ...P, id: 7 } } as RealtimeEventInput;

    expect(extractRealtimePlan(event)?.id).toBe('7');
  });

  it('extractRealtimePlan devuelve null si los datos no forman un plan', () => {
    expect(extractRealtimePlan({ data: { id: '1' } })).toBeNull();
  });

  it.each<[string, RealtimeEventInput, string | null]>([
    ['planId', { planId: '1' }, '1'],
    ['data como texto', { data: '2' }, '2'],
    ['data.planId', { data: { planId: 3 } }, '3'],
    ['data.id al borrar', { type: 'plan:deleted', data: { id: 4 } }, '4'],
    ['payload numérico', { payload: 5 }, '5'],
    ['payload.planId', { payload: { planId: '6' } }, '6'],
    ['payload.id al borrar', { type: 'plan:deleted', payload: { id: '7' } }, '7'],
    ['payload.plan.id', { payload: { plan: { id: '8' } } }, '8'],
    ['id al borrar', { type: 'plan:deleted', id: '9' }, '9'],
    ['id en otro evento', { type: 'plan:updated', id: '9' }, null],
    ['evento vacío', {}, null],
  ])('extractRealtimePlanId (%s)', (_caso, event, expected) => {
    expect(extractRealtimePlanId(event)).toBe(expected);
  });

  it.each<[string, RealtimeEventInput]>([
    ['file', { file: FILE }],
    ['attachment', { attachment: FILE }],
    ['data.file', { data: { file: FILE } }],
    ['data.attachment', { data: { attachment: FILE } }],
    ['data', { data: FILE }],
    ['payload.file', { payload: { file: FILE } }],
    ['payload.attachment', { payload: { attachment: FILE } }],
    ['payload', { payload: FILE }],
  ])('extractRealtimeAttachment lee el adjunto desde "%s"', (_origen, event) => {
    expect(extractRealtimeAttachment(event)).toMatchObject({ id: 'f1', planId: '1' });
  });

  it('extractRealtimeAttachment devuelve null sin datos de archivo', () => {
    expect(extractRealtimeAttachment({ data: { otro: true } })).toBeNull();
    expect(extractRealtimeAttachment({ payload: { otro: true } })).toBeNull();
    expect(extractRealtimeAttachment({})).toBeNull();
  });

  it.each<[string, RealtimeEventInput, string | null]>([
    ['fileId', { fileId: 'a' }, 'a'],
    ['data.fileId', { data: { fileId: 'b' } }, 'b'],
    ['data.file.id', { data: { file: { id: 'c' } } }, 'c'],
    ['data.id', { data: { id: 'd' } }, 'd'],
    ['payload.fileId', { payload: { fileId: 'e' } }, 'e'],
    ['payload.file.id', { payload: { file: { id: 'f' } } }, 'f'],
    ['payload.id', { payload: { id: 'g' } }, 'g'],
    ['sin datos', { data: {}, payload: {} }, null],
  ])('extractRealtimeFileId (%s)', (_caso, event, expected) => {
    expect(extractRealtimeFileId(event)).toBe(expected);
  });
});

describe('PlanService · tiempo real, adjuntos, listas y perfil', () => {
  let service: PlanService;
  let http: HttpTestingController;

  async function setup(initial: NutritionPlan[] = [plan('1')]): Promise<void> {
    service = TestBed.inject(PlanService);
    http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url === `${BASE}/plans`).flush(initial);
    await Promise.resolve();
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: BASE },
      ],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('plan:created agrega un plan nuevo al inicio y no duplica uno existente', async () => {
    await setup();

    service.handleRealtimeEvent({ type: 'plan:created', plan: plan('2') });
    service.handleRealtimeEvent({ type: 'plan:created', plan: plan('2', { name: 'Renombrado' }) });

    expect(service.plans().map(p => p.name)).toEqual(['Renombrado', 'Plan 1']);
  });

  it('ignora eventos sin tipo o con datos incompletos', async () => {
    await setup();
    const before = service.plans();

    service.handleRealtimeEvent({});
    service.handleRealtimeEvent({ type: 'plan:created' });
    service.handleRealtimeEvent({ type: 'plan:updated' });
    service.handleRealtimeEvent({ type: 'plan:deleted' });
    service.handleRealtimeEvent({ type: 'plan:file-added' });
    service.handleRealtimeEvent({ type: 'plan:file-removed' });

    expect(service.plans()).toEqual(before);
  });

  it('agrega, reemplaza y quita adjuntos con eventos en tiempo real', async () => {
    await setup([plan('1', { attachments: [] }), plan('2')]);

    service.handleRealtimeEvent({ type: 'plan:file-added', planId: '1', file: FILE });
    service.handleRealtimeEvent({ type: 'plan:file-added', planId: '1', file: { ...FILE, name: 'nueva.png' } });

    expect(service.plans()[0].files?.map(f => f.name)).toEqual(['nueva.png']);
    expect(service.plans()[0].attachments).toEqual(service.plans()[0].files);
    expect(service.plans()[1].files).toBeUndefined();

    service.handleRealtimeEvent({ type: 'plan:file-removed', planId: '1', fileId: 'f1' });
    expect(service.plans()[0].files).toEqual([]);
  });

  it('getPlanAttachments tolera planes nulos o datos con formato inválido', async () => {
    await setup();
    const broken = plan('x', { files: 'no-es-lista' as unknown as PlanAttachment[] });

    expect(service.getPlanAttachments(null)).toEqual([]);
    expect(service.getPlanAttachments(broken)).toEqual([]);
    expect(service.getPlanAttachments(plan('x', { attachments: [FILE] }))).toEqual([FILE]);
  });

  it('setPlanAttachments mantiene sincronizados "files" y "attachments"', async () => {
    await setup([plan('1', { attachments: [] })]);

    service.setPlanAttachments('1', [FILE]);

    expect(service.plans()[0].files).toEqual([FILE]);
    expect(service.plans()[0].attachments).toEqual([FILE]);
  });

  it('deletePlanAttachment elimina el archivo en la API', async () => {
    await setup([plan('1', { files: [FILE] })]);

    const result = service.deletePlanAttachment('1', 'f1');
    expect(service.plans()[0].files).toEqual([]); // actualización optimista
    http.expectOne(`${BASE}/plans/1/files/f1`).flush({});

    expect(await result).toBe(true);
  });

  it('deletePlanAttachment revierte el cambio si la API falla', async () => {
    await setup([plan('1', { files: [FILE] })]);

    const result = service.deletePlanAttachment('1', 'f1');
    http.expectOne(`${BASE}/plans/1/files/f1`).flush({}, { status: 403, statusText: 'Forbidden' });

    expect(await result).toBe(false);
    expect(service.plans()[0].files).toEqual([FILE]);
    expect(service.plansError()?.status).toBe(403);
  });

  it('updatePlan devuelve null y conserva el plan si la API falla', async () => {
    await setup();

    const result = service.updatePlan('1', 'Otro nombre', [{ ingredientId: 'avena', grams: 50 }]);
    http.expectOne(`${BASE}/plans/1`).flush({}, { status: 500, statusText: 'Server Error' });

    expect(await result).toBeNull();
    expect(service.plans()[0].name).toBe('Plan 1');
  });

  it('updatePlan conserva favorito, etiquetas y adjuntos al editar', async () => {
    const original = plan('1', { isFavorite: true, tags: ['surplus'], files: [FILE], attachments: [FILE] });
    await setup([original]);

    const result = service.updatePlan('1', '  Editado  ', original.items, '  ');
    const request = http.expectOne(`${BASE}/plans/1`);
    expect(request.request.body).toMatchObject({
      name: 'Editado', isFavorite: true, tags: ['surplus'], files: [FILE], attachments: [FILE],
    });
    expect(request.request.body.description).toBeUndefined();
    request.flush({ ...original, name: 'Editado' });

    expect((await result)?.name).toBe('Editado');
  });

  it('toggleFavorite devuelve false si el plan no existe', async () => {
    await setup();

    expect(await service.toggleFavorite('no-existe')).toBe(false);
  });

  it('generateShoppingList devuelve null para un plan inexistente', async () => {
    await setup();

    expect(service.generateShoppingList('no-existe')).toBeNull();
    expect(service.lists()).toEqual([]);
  });

  it('la lista de compras omite ingredientes desconocidos, se marca, se guarda y se borra', async () => {
    const items = [{ ingredientId: 'pollo', grams: 200 }, { ingredientId: 'misterio', grams: 10 }];
    await setup([plan('1', { items })]);

    const list = service.generateShoppingList('1')!;
    expect(list.items.map(i => i.ingredientId)).toEqual(['pollo']);

    service.toggleShoppingItem('otra-lista', 'pollo');
    expect(service.lists()[0].items[0].isChecked).toBe(false);
    service.toggleShoppingItem(list.id, 'pollo');
    expect(service.lists()[0].items[0].isChecked).toBe(true);
    expect(localStorage.getItem('deficcitto_lists_guest')).toContain('"isChecked":true');

    service.deleteList(list.id);
    expect(service.lists()).toEqual([]);
  });

  it('updateProfile guarda el perfil y recalcula las metas', async () => {
    await setup();
    const before = service.tdee();

    service.updateProfile({ ...DEFAULT_PROFILE, weightKg: 90 });

    expect(service.tdee()).toBeGreaterThan(before);
    expect(localStorage.getItem('deficcitto_profile_guest')).toContain('"weightKg":90');
  });

  it('si el perfil guardado está dañado usa el perfil por defecto', async () => {
    localStorage.setItem('deficcitto_profile_guest', '{esto no es json');

    await setup();

    expect(service.profile()).toEqual(DEFAULT_PROFILE);
  });

  it('al reconectar vuelve a cargar los planes para recuperar cambios perdidos', async () => {
    await setup();
    const realtime = TestBed.inject(RealtimeService);
    realtime.setConnectionStatus('reconnecting');
    TestBed.tick();

    realtime.setConnectionStatus('connected');
    TestBed.tick();

    http.expectOne(r => r.url === `${BASE}/plans`).flush([plan('1'), plan('2')]);
    await Promise.resolve();
    expect(service.plans().length).toBe(2);
  });
});
