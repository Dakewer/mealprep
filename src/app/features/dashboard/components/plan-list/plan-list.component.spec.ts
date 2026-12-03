import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../../../core/config/api-base-url.token';
import { httpErrorInterceptor } from '../../../../core/interceptors/http-error.interceptor';
import { NutritionPlan, PlanAttachment } from '../../../../core/models/app.models';
import { NotificationService } from '../../../../core/services/notification.service';
import { PlanService } from '../../../../core/services/plan.service';
import { RealtimeService } from '../../../../core/services/realtime.service';
import { PlanListComponent } from './plan-list.component';

const BASE = 'http://api.test';

function makePlan(id: string, over: Partial<NutritionPlan> = {}): NutritionPlan {
  return {
    id,
    name: `Plan ${id}`,
    macroGoals: { calories: 500, protein: 40, carbs: 50, fat: 15 },
    items: [{ ingredientId: 'pollo', grams: 200 }],
    createdAt: '2026-11-01T12:00:00.000Z',
    isFavorite: false,
    tags: ['deficit'],
    ...over,
  };
}

describe('PlanListComponent · Estados de UI (carga, error, vacío), tiempo real y portada', () => {
  let fixture: ComponentFixture<PlanListComponent>;
  let http: HttpTestingController;
  let realtime: RealtimeService;

  async function setupWithPlans(initialPlans: NutritionPlan[]): Promise<void> {
    TestBed.inject(PlanService);
    http.expectOne(r => r.url === `${BASE}/plans`).flush(initialPlans);
    fixture = TestBed.createComponent(PlanListComponent);
    await Promise.resolve();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PlanListComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: BASE },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    realtime = TestBed.inject(RealtimeService);
  });

  afterEach(() => {
    http.verify();
  });

  // ── B3: Pruebas de estados de carga, error y vacío consumiendo la API ──

  it('B3 (carga): muestra el skeleton de carga mientras la petición GET /plans está en curso', async () => {
    TestBed.inject(PlanService);
    const pendingReq = http.expectOne(r => r.url === `${BASE}/plans`);

    fixture = TestBed.createComponent(PlanListComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="plan-list-loading"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="plan-list-error"]')).toBeFalsy();
    expect(fixture.nativeElement.querySelector('[data-testid="plan-list-empty"]')).toBeFalsy();

    pendingReq.flush([makePlan('plan-1', { name: 'Plan Cargado' })]);
    await Promise.resolve();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="plan-list-loading"]')).toBeFalsy();
    expect(fixture.nativeElement.textContent).toContain('Plan Cargado');
  });

  it('B3 (error): muestra estado de error si GET /plans falla y permite reintentar la carga', async () => {
    TestBed.inject(PlanService);
    http
      .expectOne(r => r.url === `${BASE}/plans`)
      .flush({ message: 'Error interno' }, { status: 500, statusText: 'Server Error' });

    fixture = TestBed.createComponent(PlanListComponent);
    await Promise.resolve();
    fixture.detectChanges();

    const errorBox: HTMLElement = fixture.nativeElement.querySelector('[data-testid="plan-list-error"]');
    expect(errorBox).toBeTruthy();
    expect(errorBox.textContent).toContain('No pudimos cargar tus planes');

    // Al pulsar "Reintentar carga" dispara un nuevo GET /plans y recupera la lista
    const retryPromise = fixture.componentInstance.retryLoad();
    const retryReq = http.expectOne(r => r.url === `${BASE}/plans`);
    retryReq.flush([makePlan('plan-ok', { name: 'Plan Recuperado' })]);
    await retryPromise;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="plan-list-error"]')).toBeFalsy();
    expect(fixture.nativeElement.textContent).toContain('Plan Recuperado');
  });

  it('B3 (vacío): muestra estado vacío cuando la API devuelve una lista sin planes y permite emitir createRequested', async () => {
    await setupWithPlans([]);

    const emptyBox: HTMLElement = fixture.nativeElement.querySelector('[data-testid="plan-list-empty"]');
    expect(emptyBox).toBeTruthy();
    expect(emptyBox.textContent).toContain('Todavía no tienes planes guardados');

    let createEmitted = false;
    fixture.componentInstance.createRequested.subscribe(() => (createEmitted = true));
    const actionBtn: HTMLButtonElement = emptyBox.querySelector('button')!;
    actionBtn.click();
    expect(createEmitted).toBe(true);
  });

  it('B3 (vacío de búsqueda): muestra estado sin coincidencias cuando la búsqueda no encuentra planes', async () => {
    await setupWithPlans([makePlan('plan-1', { name: 'Desayuno de avena' })]);

    fixture.componentInstance.debouncedSearch.set('salmon inexistente');
    fixture.detectChanges();

    const emptySearch: HTMLElement = fixture.nativeElement.querySelector('[data-testid="plan-list-empty-search"]');
    expect(emptySearch).toBeTruthy();
    expect(emptySearch.textContent).toContain('Sin coincidencias para tu búsqueda');
  });

  // ── B2 / B3 / B4: Portada, tiempo real, limpieza y modo sin conexión ──

  it('muestra miniatura de portada con lazy loading y dimensiones explícitas cuando el plan tiene imagen adjunta', async () => {
    const imageAtt: PlanAttachment = {
      id: 'img-1',
      planId: 'plan-1',
      name: 'portada.jpg',
      mimeType: 'image/jpeg',
      size: 120000,
      url: '/uploads/portada.jpg',
      createdAt: '2026-11-01T12:00:00.000Z',
    };
    const pdfAtt: PlanAttachment = {
      id: 'pdf-1',
      planId: 'plan-2',
      name: 'guia.pdf',
      mimeType: 'application/pdf',
      size: 350000,
      url: '/uploads/guia.pdf',
      createdAt: '2026-11-01T12:00:00.000Z',
    };

    await setupWithPlans([
      makePlan('plan-1', { name: 'Plan con Imagen', files: [imageAtt] }),
      makePlan('plan-2', { name: 'Plan solo PDF', files: [pdfAtt] }),
    ]);

    const thumbs = fixture.nativeElement.querySelectorAll('[data-testid="plan-cover-thumbnail"]');
    expect(thumbs.length).toBe(1);
    const img = thumbs[0] as HTMLImageElement;
    expect(img.src).toContain('http://api.test/uploads/portada.jpg');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('width')).toBe('320');
    expect(img.getAttribute('height')).toBe('136');
    expect(img.getAttribute('alt')).toBe('Portada de Plan con Imagen');
  });

  it('actualiza la lista sin recargar cuando llega un evento plan:created o plan:deleted en tiempo real', async () => {
    await setupWithPlans([makePlan('plan-1', { name: 'Plan con Imagen' })]);

    realtime.emit(
      {
        type: 'plan:created',
        payload: makePlan('plan-3', { name: 'Cena Proteica RT' }),
      },
      false,
    );
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Cena Proteica RT');

    realtime.emit({ type: 'plan:deleted', payload: { id: 'plan-1' } }, false);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Plan con Imagen');
  });

  it('limpia la suscripción con takeUntilDestroyed al destruir el componente para no duplicar notificaciones', async () => {
    await setupWithPlans([makePlan('plan-1')]);

    const notif = TestBed.inject(NotificationService);
    notif.dismissAll();

    fixture.destroy();

    realtime.emit(
      {
        type: 'plan:created',
        payload: makePlan('plan-99', { name: 'No debe notificar en componente destruido' }),
      },
      false,
    );

    expect(notif.notifications().length).toBe(0);
  });

  it('muestra aviso claro si el usuario intenta marcar favorito sin conexión', async () => {
    await setupWithPlans([makePlan('plan-1')]);

    const notif = TestBed.inject(NotificationService);
    notif.dismissAll();
    realtime.setConnectionStatus('disconnected');
    fixture.detectChanges();

    const banner = fixture.nativeElement.querySelector('[data-testid="plan-list-offline-banner"]');
    expect(banner).toBeTruthy();

    await fixture.componentInstance.toggleFavorite('plan-1');
    expect(notif.notifications().some(n => n.type === 'warning')).toBe(true);
  });
});
