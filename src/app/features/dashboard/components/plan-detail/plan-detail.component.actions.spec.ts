import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { API_BASE_URL } from '../../../../core/config/api-base-url.token';
import { httpErrorInterceptor } from '../../../../core/interceptors/http-error.interceptor';
import { NutritionPlan, PlanAttachment } from '../../../../core/models/app.models';
import { NotificationService } from '../../../../core/services/notification.service';
import { PlanService } from '../../../../core/services/plan.service';
import { RealtimeService } from '../../../../core/services/realtime.service';
import { PlanDetailComponent } from './plan-detail.component';

const BASE = 'http://api.test';

function attachment(over: Partial<PlanAttachment> = {}): PlanAttachment {
  return {
    id: 'f1',
    planId: 'plan-1',
    name: 'foto.png',
    mimeType: 'image/png',
    size: 2048,
    url: '/uploads/foto.png',
    createdAt: '2026-11-01T10:00:00.000Z',
    ...over,
  };
}

function makePlan(over: Partial<NutritionPlan> = {}): NutritionPlan {
  return {
    id: 'plan-1',
    name: 'Desayuno Fitness',
    macroGoals: { calories: 450, protein: 25, carbs: 50, fat: 0 },
    items: [{ ingredientId: 'pollo', grams: 200 }],
    createdAt: '2026-11-01T08:00:00.000Z',
    isFavorite: false,
    tags: ['deficit'],
    files: [],
    ...over,
  };
}

describe('PlanDetailComponent · carga, acciones y errores', () => {
  let fixture: ComponentFixture<PlanDetailComponent>;
  let component: PlanDetailComponent;
  let http: HttpTestingController;
  let realtime: RealtimeService;
  let notif: NotificationService;
  let navigate: ReturnType<typeof vi.spyOn>;

  const messages = (): string[] => notif.notifications().map(n => n.message);
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const settle = (): Promise<void> => new Promise(resolve => setTimeout(resolve));

  /** El plan ya está en la caché de PlanService. */
  async function initFromStore(plan: NutritionPlan = makePlan()): Promise<void> {
    TestBed.inject(PlanService);
    http.expectOne(r => r.url === `${BASE}/plans`).flush([plan]);
    await Promise.resolve();
    fixture = TestBed.createComponent(PlanDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** El plan no está en caché: el componente lo pide por id. */
  async function initByFetch(
    body: object = makePlan(),
    options: { status?: number; statusText?: string } = {},
  ): Promise<void> {
    TestBed.inject(PlanService);
    http.expectOne(r => r.url === `${BASE}/plans`).flush([]);
    await Promise.resolve();
    fixture = TestBed.createComponent(PlanDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne(`${BASE}/plans/plan-1`).flush(body, options);
    await settle();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PlanDetailComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: BASE },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'plan-1' }) } },
        },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    realtime = TestBed.inject(RealtimeService);
    notif = TestBed.inject(NotificationService);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    http.verify();
  });

  // ── Carga del detalle ─────────────────────────────────────

  it('pide el plan por id cuando no está en la caché', async () => {
    await initByFetch();

    expect(component.plan()?.name).toBe('Desayuno Fitness');
    expect(component.isLoadingDetail()).toBe(false);
  });

  it('con 403 muestra "No tienes acceso" y permite volver al dashboard', async () => {
    await initByFetch({}, { status: 403, statusText: 'Forbidden' });

    expect(component.isForbidden()).toBe(true);
    expect(text()).toContain('No tienes acceso a este plan');
    fixture.nativeElement.querySelector('app-error-state button').click();
    expect(navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('con 404 muestra "Plan no encontrado" y no calcula datos', async () => {
    await initByFetch({}, { status: 404, statusText: 'Not Found' });

    expect(text()).toContain('Plan no encontrado');
    expect(component.detailedItems()).toEqual([]);
    expect(component.macroPercentages()).toEqual({ protein: 0, carbs: 0, fat: 0 });
  });

  it('las acciones no hacen nada si no hay un plan cargado', async () => {
    await initByFetch({}, { status: 404, statusText: 'Not Found' });

    await component.toggleFavorite();
    component.generateShoppingList();
    component.requestDelete();
    await component.onDeleteConfirmed();
    await component.retryLoadAttachments();
    await component.onDeleteAttachmentConfirmed();
    component.onFileUploaded(attachment());
    await component.fetchPlanById('');
    await component.loadAttachments('');

    http.expectNone(() => true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('si el plan llega sin lista de archivos, la pide a la API', async () => {
    await initFromStore(makePlan({ files: undefined }));

    http.expectOne(`${BASE}/plans/plan-1/files`).flush([attachment()]);
    await settle();

    expect(component.attachments().map(a => a.id)).toEqual(['f1']);
    expect(component.isLoadingAttachments()).toBe(false);
  });

  it('guarda el error de adjuntos y permite reintentar', async () => {
    await initFromStore();

    const first = component.retryLoadAttachments();
    http.expectOne(`${BASE}/plans/plan-1/files`).flush({}, { status: 500, statusText: 'Server Error' });
    await first;
    expect(component.attachmentsError()?.status).toBe(500);

    const second = component.retryLoadAttachments();
    http.expectOne(`${BASE}/plans/plan-1/files`).flush([attachment()]);
    await second;
    expect(component.attachmentsError()).toBeNull();
    expect(component.attachments().length).toBe(1);
  });

  it('al reconectar vuelve a pedir el plan y sus adjuntos', async () => {
    await initByFetch();
    realtime.setConnectionStatus('reconnecting');
    fixture.detectChanges();

    realtime.setConnectionStatus('connected');
    fixture.detectChanges();

    http.expectOne(r => r.url === `${BASE}/plans`).flush([]); // resincronización de PlanService
    http.expectOne(`${BASE}/plans/plan-1`).flush(makePlan({ name: 'Resincronizado' }));
    http.expectOne(`${BASE}/plans/plan-1/files`).flush([]);
    await settle();
    expect(component.plan()?.name).toBe('Resincronizado');
  });

  // ── Cálculos y formatos ───────────────────────────────────

  it('calcula el aporte de cada ingrediente según sus gramos', async () => {
    await initFromStore(
      makePlan({ items: [{ ingredientId: 'pollo', grams: 200 }, { ingredientId: 'misterio', grams: 50 }] }),
    );

    const [known, unknown] = component.detailedItems();

    expect(known).toMatchObject({ ingredientName: 'Pechuga de pollo', calories: 330, protein: 62, fat: 7.2 });
    expect(unknown).toMatchObject({ ingredientName: 'misterio', category: 'Abarrotes', unit: 'g', calories: 0 });
  });

  it('reparte las calorías entre macros (4, 4 y 9 kcal por gramo)', async () => {
    await initFromStore(makePlan({ macroGoals: { calories: 480, protein: 30, carbs: 45, fat: 20 } }));

    expect(component.macroPercentages()).toEqual({ protein: 25, carbs: 38, fat: 38 });
  });

  it('con macros en cero devuelve porcentajes en cero', async () => {
    await initFromStore(makePlan({ macroGoals: { calories: 0, protein: 0, carbs: 0, fat: 0 } }));

    expect(component.macroPercentages()).toEqual({ protein: 0, carbs: 0, fat: 0 });
  });

  it.each([
    ['application/pdf', 'guia', 'PDF'],
    ['', 'guia.PDF', 'PDF'],
    ['image/jpeg', 'a', 'JPG'],
    ['image/jpg', 'a', 'JPG'],
    ['image/png', 'a', 'PNG'],
    ['image/webp', 'a', 'WEBP'],
    ['text/plain', 'a', 'PLAIN'],
    ['', 'a', 'ARCHIVO'],
  ])('formatFileType: mime "%s" y nombre "%s" → %s', async (mimeType, name, expected) => {
    await initFromStore();

    expect(component.formatFileType(attachment({ mimeType, name }))).toBe(expected);
  });

  it.each([
    [-1, '0 KB'],
    [Number.NaN, '0 KB'],
    [0, '0.0 KB'],
    [1536, '1.5 KB'],
    [20 * 1024, '20 KB'],
    [1024 * 1024, '1.00 MB'],
  ])('formatFileSize(%d) → "%s"', async (bytes, expected) => {
    await initFromStore();

    expect(component.formatFileSize(bytes)).toBe(expected);
  });

  it('distingue imágenes de documentos PDF', async () => {
    await initFromStore();
    const pdf = attachment({ mimeType: 'application/pdf', name: 'a.pdf' });

    expect(component.isImageAttachment(attachment())).toBe(true);
    expect(component.isImageAttachment(pdf)).toBe(false);
    expect(component.isPdfAttachment(pdf)).toBe(true);
    expect(component.isPdfAttachment(attachment())).toBe(false);
  });

  it.each([
    ['Verduras', 'cat-badge--verduras'],
    ['Carnes', 'cat-badge--carnes'],
    ['Lácteos', 'cat-badge--lacteos'],
    ['Otra', 'cat-badge--abarrotes'],
  ])('asigna a la categoría %s la clase %s', async (category, cssClass) => {
    await initFromStore();

    expect(component.categoryColorClass(category)).toBe(cssClass);
  });

  // ── Archivos adjuntos ─────────────────────────────────────

  it('si la descarga falla muestra el mensaje de error', async () => {
    await initFromStore();

    const download = component.openOrDownloadAttachment(attachment());
    http
      .expectOne(`${BASE}/plans/plan-1/files/f1`)
      .flush(new Blob(), { status: 404, statusText: 'Not Found' });
    await download;

    expect(component.attachmentActionError()).toBe('No encontramos lo que buscabas.');
  });

  it('sin conexión no abre el modal para eliminar un archivo', async () => {
    await initFromStore();
    realtime.setConnectionStatus('disconnected');

    component.requestDeleteAttachment(attachment());

    expect(component.attachmentPendingDeletion()).toBeNull();
    expect(component.offlineActionWarning()).toContain('No puedes eliminar archivos');
  });

  it('si se pierde la conexión antes de confirmar, no elimina el archivo', async () => {
    await initFromStore(makePlan({ files: [attachment()] }));
    component.requestDeleteAttachment(attachment());
    realtime.setConnectionStatus('disconnected');

    await component.onDeleteAttachmentConfirmed();

    expect(component.attachments().length).toBe(1);
    expect(component.attachmentPendingDeletion()).toBeNull();
  });

  it('ante un error 500 al eliminar conserva el archivo y muestra el mensaje', async () => {
    await initFromStore(makePlan({ files: [attachment()] }));
    component.requestDeleteAttachment(attachment());

    const confirm = component.onDeleteAttachmentConfirmed();
    http.expectOne(`${BASE}/plans/plan-1/files/f1`).flush({}, { status: 500, statusText: 'Server Error' });
    await confirm;

    expect(component.attachments().length).toBe(1);
    expect(component.attachmentActionError()).toContain('El servidor tuvo un problema');
  });

  it('cancelar olvida el archivo pendiente', async () => {
    await initFromStore();
    component.requestDeleteAttachment(attachment());

    component.onDeleteAttachmentCancelled();

    expect(component.attachmentPendingDeletion()).toBeNull();
  });

  it('un archivo recién subido se agrega y, si se repite el id, se reemplaza', async () => {
    await initFromStore();

    component.onFileUploaded(attachment());
    component.onFileUploaded(attachment({ name: 'foto-v2.png' }));

    expect(component.attachments().map(a => a.name)).toEqual(['foto-v2.png']);
  });

  // ── Favorito, lista de compras y eliminación ──────────────

  it.each([
    [false, 'añadido a favoritos'],
    [true, 'retirado de favoritos'],
  ])('al alternar un favorito (antes: %s) avisa que fue %s', async (isFavorite, message) => {
    await initFromStore(makePlan({ isFavorite }));

    const toggle = component.toggleFavorite();
    http.expectOne(`${BASE}/plans/plan-1`).flush(makePlan({ isFavorite: !isFavorite }));
    await toggle;

    expect(messages().at(-1)).toContain(message);
  });

  it('si la API rechaza el favorito no muestra aviso de éxito', async () => {
    await initFromStore();

    const toggle = component.toggleFavorite();
    http.expectOne(`${BASE}/plans/plan-1`).flush({}, { status: 403, statusText: 'Forbidden' });
    await toggle;

    expect(component.plan()?.isFavorite).toBe(false);
    expect(messages().some(m => m.includes('favoritos'))).toBe(false);
  });

  it('sin conexión bloquea favoritos y eliminación del plan', async () => {
    await initFromStore();
    realtime.setConnectionStatus('disconnected');
    const open = vi.spyOn(component.confirmModal()!, 'open');

    await component.toggleFavorite();
    component.requestDelete();

    http.expectNone(`${BASE}/plans/plan-1`);
    expect(open).not.toHaveBeenCalled();
    expect(messages().length).toBe(2);
  });

  it('genera la lista de compras y vuelve al dashboard', async () => {
    await initFromStore();

    component.generateShoppingList();

    expect(component.plans.lists()[0].planId).toBe('plan-1');
    expect(navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('abre el modal de confirmación con el nombre del plan', async () => {
    await initFromStore();
    const open = vi.spyOn(component.confirmModal()!, 'open');

    component.requestDelete();

    expect(open).toHaveBeenCalledWith('Desayuno Fitness');
  });

  it('al eliminar el plan avisa y vuelve al dashboard', async () => {
    await initFromStore();

    const confirm = component.onDeleteConfirmed();
    http.expectOne(`${BASE}/plans/plan-1`).flush({});
    await confirm;
    // Al desaparecer de la caché, el componente confirma contra la API que ya no existe
    TestBed.tick();
    http.match(`${BASE}/plans/plan-1`).forEach(r => r.flush({}, { status: 404, statusText: 'Not Found' }));

    expect(navigate).toHaveBeenCalledWith(['/dashboard']);
    expect(messages()).toContain('El plan "Desayuno Fitness" fue eliminado.');
  });

  it('si falla la eliminación se queda en el detalle', async () => {
    await initFromStore();

    const confirm = component.onDeleteConfirmed();
    http.expectOne(`${BASE}/plans/plan-1`).flush({}, { status: 500, statusText: 'Server Error' });
    await confirm;

    expect(navigate).not.toHaveBeenCalled();
    expect(component.plan()?.id).toBe('plan-1');
  });

  // ── Tiempo real sobre un plan cargado por id ──────────────

  it('aplica plan:updated y avisa; ignora los de otros planes', async () => {
    await initByFetch();

    realtime.emit({ type: 'plan:updated', payload: makePlan({ id: 'otro', name: 'Ajeno' }) });
    expect(component.plan()?.name).toBe('Desayuno Fitness');

    realtime.emit({ type: 'plan:updated', payload: makePlan({ name: 'Editado en otra sesión' }) });

    expect(component.plan()?.name).toBe('Editado en otra sesión');
    expect(messages().at(-1)).toContain('se actualizó en tiempo real');
  });

  it('con plan:deleted avisa y regresa al dashboard', async () => {
    await initByFetch();

    realtime.emit({ type: 'plan:deleted', payload: { id: 'plan-1' } });

    expect(component.plan()).toBeUndefined();
    expect(navigate).toHaveBeenCalledWith(['/dashboard']);
    expect(messages()).toContain('Este plan fue eliminado en otra sesión.');
  });

  it('agrega y quita adjuntos remotos, y cierra el modal si se borra el pendiente', async () => {
    await initByFetch(makePlan({ files: [], attachments: [] }));

    realtime.emit({ type: 'plan:file-added', planId: 'plan-1', file: attachment() });
    expect(component.attachments().length).toBe(1);
    component.requestDeleteAttachment(attachment());

    realtime.emit({ type: 'plan:file-removed', planId: 'plan-1', fileId: 'f1' });

    expect(component.attachments()).toEqual([]);
    expect(component.attachmentPendingDeletion()).toBeNull();
    expect(messages().at(-1)).toBe('Un archivo adjunto fue eliminado en tiempo real.');
  });
});
