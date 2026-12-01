import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { API_BASE_URL } from '../../../../core/config/api-base-url.token';
import { httpErrorInterceptor } from '../../../../core/interceptors/http-error.interceptor';
import { NutritionPlan } from '../../../../core/models/app.models';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { PlanService } from '../../../../core/services/plan.service';
import { RealtimeService, WEBSOCKET_FACTORY } from '../../../../core/services/realtime.service';
import { expInSeconds, fakeJwt } from '../../../../core/testing/fake-jwt';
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

/** Cinco planes con páginas de cuatro: la segunda página tiene un solo elemento. */
const FIVE_PLANS = [
  makePlan('1', { name: 'Desayuno', tags: ['surplus'] }),
  makePlan('2', { name: 'Comida', items: [{ ingredientId: 'avena', grams: 60 }] }),
  makePlan('3', { name: 'Cena' }),
  makePlan('4', { name: 'Colación' }),
  makePlan('5', { name: 'Extra' }),
];

describe('PlanListComponent · búsqueda, paginación y acciones', () => {
  let fixture: ComponentFixture<PlanListComponent>;
  let component: PlanListComponent;
  let http: HttpTestingController;
  let realtime: RealtimeService;
  let notif: NotificationService;

  const messages = (): string[] => notif.notifications().map(n => n.message);
  const query = <T extends Element = HTMLElement>(selector: string): T | null =>
    fixture.nativeElement.querySelector(selector);
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  /** Crea el componente y contesta la carga inicial de planes. */
  async function init(plans: NutritionPlan[] = FIVE_PLANS): Promise<void> {
    TestBed.inject(PlanService);
    http.expectOne(r => r.url === `${BASE}/plans`).flush(plans);
    await Promise.resolve();
    fixture = TestBed.createComponent(PlanListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function type(value: string): void {
    const input = query<HTMLInputElement>('input.search-input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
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
        // Mock del WebSocket: al iniciar sesión no se abre una conexión real
        { provide: WEBSOCKET_FACTORY, useValue: () => ({ close: () => undefined }) },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    realtime = TestBed.inject(RealtimeService);
    notif = TestBed.inject(NotificationService);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  // ── Búsqueda ──────────────────────────────────────────────

  it('aplica el filtro solo después de 300 ms sin escribir (debounce)', async () => {
    await init();
    vi.useFakeTimers();

    type('des');
    vi.advanceTimersByTime(200);
    type('desayuno');
    vi.advanceTimersByTime(299);
    expect(component.filteredPlans().length).toBe(5);

    vi.advanceTimersByTime(1);
    expect(component.filteredPlans().map(p => p.name)).toEqual(['Desayuno']);
  });

  it.each([
    ['nombre sin importar mayúsculas', '  CENA ', ['Cena']],
    ['etiqueta', 'surplus', ['Desayuno']],
    ['ingrediente', 'avena', ['Comida']],
  ])('busca por %s', async (_criterio, term, expected) => {
    await init();

    component.debouncedSearch.set(term);

    expect(component.filteredPlans().map(p => p.name)).toEqual(expected);
  });

  it('al buscar regresa a la página 1', async () => {
    await init();
    component.goToPage(2);
    vi.useFakeTimers();

    type('plan');
    vi.advanceTimersByTime(300);

    expect(component.currentPage()).toBe(1);
  });

  it('sin coincidencias muestra el estado vacío y el botón de limpiar restaura la lista', async () => {
    await init();
    vi.useFakeTimers();
    type('zzz');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(text()).toContain('Sin coincidencias para tu búsqueda');

    query<HTMLButtonElement>('button.clear-search-btn')!.click();
    fixture.detectChanges();

    expect(component.searchInputRaw()).toBe('');
    expect(component.filteredPlans().length).toBe(5);
  });

  it('limpiar la búsqueda cancela un filtro que todavía estaba pendiente', async () => {
    await init();
    vi.useFakeTimers();
    type('cena');

    component.clearSearch();
    vi.advanceTimersByTime(300);

    expect(component.debouncedSearch()).toBe('');
  });

  it('al destruir el componente se cancela el temporizador de búsqueda', async () => {
    await init();
    vi.useFakeTimers();
    type('cena');

    fixture.destroy();
    vi.advanceTimersByTime(300);

    expect(component.debouncedSearch()).toBe('');
  });

  // ── Paginación ────────────────────────────────────────────

  it('muestra cuatro planes por página y navega con los botones', async () => {
    await init();
    expect(fixture.nativeElement.querySelectorAll('li.plan').length).toBe(4);
    const [prev, next] = Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('.pagination__btn'),
    );

    next.click();
    fixture.detectChanges();
    expect(component.pagedPlans().map(p => p.id)).toEqual(['5']);

    prev.click();
    fixture.detectChanges();
    expect(component.currentPage()).toBe(1);
  });

  it('no permite salir del rango de páginas (valores límite)', async () => {
    await init();

    component.prevPage();
    component.goToPage(0);
    component.goToPage(3);
    expect(component.currentPage()).toBe(1);

    component.goToPage(2);
    component.nextPage();
    expect(component.currentPage()).toBe(2);
  });

  // ── Estados de la vista ───────────────────────────────────

  it('sin planes ofrece crear el primero y emite createRequested', async () => {
    await init([]);
    const createRequested = vi.fn<() => void>();
    component.createRequested.subscribe(createRequested);

    query<HTMLButtonElement>('app-empty-state button')!.click();

    expect(text()).toContain('Todavía no tienes planes guardados');
    expect(createRequested).toHaveBeenCalledOnce();
  });

  it('muestra el estado de carga', async () => {
    await init();

    component.isLoading.set(true);
    fixture.detectChanges();

    expect(query('app-loading-state')).not.toBeNull();
    expect(query('li.plan')).toBeNull();
  });

  it('el estado de error permite reintentar la carga', async () => {
    await init();
    component.hasError.set(true);
    fixture.detectChanges();

    query<HTMLButtonElement>('app-error-state button')!.click();
    http.expectOne(r => r.url === `${BASE}/plans`).flush(FIVE_PLANS);
    await fixture.whenStable();

    expect(component.hasError()).toBe(false);
    expect(component.isLoading()).toBe(false);
    expect(messages()).toContain('Planes recargados exitosamente.');
  });

  it('sin conexión no intenta recargar y avisa al usuario', async () => {
    await init();
    realtime.setConnectionStatus('disconnected');

    await component.retryLoad();

    http.expectNone(r => r.url === `${BASE}/plans`);
    expect(messages().at(-1)).toContain('Sigues sin conexión');
  });

  it('simulateReload() vuelve a pedir los planes', async () => {
    await init();

    const reload = component.simulateReload();
    expect(component.isLoading()).toBe(true);
    http.expectOne(r => r.url === `${BASE}/plans`).flush([makePlan('9')]);
    await reload;

    expect(component.isLoading()).toBe(false);
    expect(component.plans.plans().map(p => p.id)).toEqual(['9']);
  });

  it('al recuperar la conexión limpia el error local', async () => {
    await init();
    realtime.setConnectionStatus('reconnecting');
    fixture.detectChanges();
    component.hasError.set(true);

    realtime.setConnectionStatus('connected');
    fixture.detectChanges();
    // PlanService también resincroniza al reconectar
    http.expectOne(r => r.url === `${BASE}/plans`).flush(FIVE_PLANS);

    expect(component.hasError()).toBe(false);
  });

  // ── Tarjetas ──────────────────────────────────────────────

  it('muestra el nombre del ingrediente, o su id si no está en el catálogo', async () => {
    await init();

    expect(component.ingredientName('pollo')).toBe('Pechuga de pollo');
    expect(component.ingredientName('desconocido')).toBe('desconocido');
  });

  it('resume los ingredientes cuando hay más de tres', async () => {
    const items = ['pollo', 'arroz', 'avena', 'huevo', 'leche'].map(ingredientId => ({ ingredientId, grams: 50 }));

    await init([makePlan('1', { items })]);

    expect(query('.plan__more-items')!.textContent).toContain('+2 ingredientes más');
  });

  it('identifica los planes de otro usuario solo cuando hay sesión', async () => {
    await init();
    expect(component.isOtherUserPlan(makePlan('x', { ownerId: 'usr-9' }))).toBe(false);

    const auth = TestBed.inject(AuthService);
    const login = auth.login({ email: 'admin@test.com', password: 'Clave12345' });
    http.expectOne(`${BASE}/auth/login`).flush({
      token: fakeJwt({ exp: expInSeconds(3600), sub: 'usr-1', role: 'admin' }),
      user: { id: 'usr-1', name: 'Admin', email: 'admin@test.com', role: 'admin' },
    });
    await login;

    expect(component.isOtherUserPlan(makePlan('x', { ownerId: 'usr-9' }))).toBe(true);
    expect(component.isOtherUserPlan(makePlan('x', { ownerId: 'usr-1' }))).toBe(false);
    TestBed.tick();
    http.expectOne(r => r.url === `${BASE}/plans`).flush([]);
  });

  // ── Lista de compras y favoritos ──────────────────────────

  it('genera la lista de compras y avisa al dashboard', async () => {
    await init();
    const listGenerated = vi.fn<() => void>();
    component.listGenerated.subscribe(listGenerated);

    component.generate('1');

    expect(listGenerated).toHaveBeenCalledOnce();
    expect(messages()).toContain('Lista de compras generada correctamente.');
  });

  it('no emite nada si el plan de la lista de compras no existe', async () => {
    await init();
    const listGenerated = vi.fn<() => void>();
    component.listGenerated.subscribe(listGenerated);

    component.generate('no-existe');

    expect(listGenerated).not.toHaveBeenCalled();
  });

  it('con conexión guarda el favorito en la API', async () => {
    await init();

    const toggle = component.toggleFavorite('1');
    const request = http.expectOne(`${BASE}/plans/1`);
    expect(request.request.body).toEqual({ isFavorite: true });
    request.flush(makePlan('1', { isFavorite: true }));
    await toggle;

    expect(component.plans.plans()[0].isFavorite).toBe(true);
  });

  // ── Eliminación ───────────────────────────────────────────

  it('requestDelete() recuerda el plan y abre el modal de confirmación', async () => {
    await init();
    const open = vi.spyOn(component.confirmModal(), 'open');

    await component.remove('3', 'Cena');

    expect(component.planPendingDeletion()).toEqual({ id: '3', name: 'Cena' });
    expect(open).toHaveBeenCalledWith('Cena');
  });

  it('sin conexión no abre el modal de eliminación', async () => {
    await init();
    realtime.setConnectionStatus('disconnected');
    const open = vi.spyOn(component.confirmModal(), 'open');

    component.requestDelete(FIVE_PLANS[0]);

    expect(open).not.toHaveBeenCalled();
    expect(component.planPendingDeletion()).toBeNull();
  });

  it('cancelar la eliminación olvida el plan pendiente', async () => {
    await init();
    component.requestDelete(FIVE_PLANS[0]);

    component.onDeleteCancelled();

    expect(component.planPendingDeletion()).toBeNull();
  });

  it('confirmar sin un plan pendiente no llama a la API', async () => {
    await init();

    await component.onDeleteConfirmed();

    http.expectNone(r => r.method === 'DELETE');
  });

  it('si se pierde la conexión antes de confirmar, no elimina', async () => {
    await init();
    component.requestDelete(FIVE_PLANS[0]);
    realtime.setConnectionStatus('disconnected');

    await component.onDeleteConfirmed();

    http.expectNone(r => r.method === 'DELETE');
    expect(component.planPendingDeletion()).toBeNull();
    expect(messages().at(-1)).toContain('No se pudo eliminar el plan');
  });

  it('al eliminar el único plan de la última página retrocede una página', async () => {
    await init();
    component.goToPage(2);
    component.requestDelete(FIVE_PLANS[4]);

    const confirm = component.onDeleteConfirmed();
    http.expectOne(`${BASE}/plans/5`).flush({});
    await confirm;

    expect(component.currentPage()).toBe(1);
    expect(component.isLoading()).toBe(false);
    expect(messages()).toContain('Plan "Extra" eliminado correctamente.');
  });

  it.each([
    [403, 'Forbidden'],
    [500, 'Server Error'],
  ])('si la API responde %i conserva el plan y la página', async (status, statusText) => {
    await init();
    component.goToPage(2);
    component.requestDelete(FIVE_PLANS[4]);

    const confirm = component.onDeleteConfirmed();
    http.expectOne(`${BASE}/plans/5`).flush({}, { status, statusText });
    await confirm;

    expect(component.plans.plans().length).toBe(5);
    expect(component.currentPage()).toBe(2);
    expect(component.isLoading()).toBe(false);
    expect(messages().some(m => m.includes('eliminado correctamente'))).toBe(false);
  });

  // ── Tiempo real ───────────────────────────────────────────

  it('avisa cuando otro cliente actualiza un plan', async () => {
    await init();

    realtime.emit({ type: 'plan:updated', payload: makePlan('1', { name: 'Desayuno nuevo' }) });

    expect(messages()).toContain('El plan "Desayuno nuevo" se actualizó en tiempo real.');
  });

  it('ignora eventos de creación o actualización sin datos del plan', async () => {
    await init();

    realtime.emit({ type: 'plan:created', payload: { incompleto: true } });
    realtime.emit({ type: 'plan:updated', payload: { incompleto: true } });

    expect(messages()).toEqual([]);
  });

  it('si el plan pendiente se borra en otra sesión cierra el modal y ajusta la página', async () => {
    await init();
    component.goToPage(2);
    component.requestDelete(FIVE_PLANS[4]);
    const close = vi.spyOn(component.confirmModal(), 'close');

    realtime.emit({ type: 'plan:deleted', payload: { id: '5' } });

    expect(close).toHaveBeenCalled();
    expect(component.planPendingDeletion()).toBeNull();
    expect(component.currentPage()).toBe(1);
  });
});
