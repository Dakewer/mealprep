import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { API_BASE_URL } from '../../../../core/config/api-base-url.token';
import { UNSAVED_CHANGES_MESSAGE } from '../../../../core/guards/unsaved-changes.guard';
import { httpErrorInterceptor } from '../../../../core/interceptors/http-error.interceptor';
import { NutritionPlan } from '../../../../core/models/app.models';
import { PlanEditComponent } from './plan-edit.component';

const BASE = 'http://api.test';

const PLAN: NutritionPlan = {
  id: 'plan-001',
  name: 'Desayuno proteico',
  macroGoals: { calories: 233, protein: 10, carbs: 40, fat: 4 },
  items: [{ ingredientId: 'avena', grams: 60 }],
  createdAt: '2026-10-11T12:00:00.000Z',
  isFavorite: false,
  tags: ['maintenance'],
};

describe('PlanEditComponent · navegación y cambios sin guardar', () => {
  let fixture: ComponentFixture<PlanEditComponent>;
  let component: PlanEditComponent;
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  async function loadPlans(): Promise<void> {
    http.expectOne(r => r.url === `${BASE}/plans`).flush([PLAN]);
    await Promise.resolve();
    fixture.detectChanges();
  }

  function makeDirty(): void {
    const builder = component.builder()!;
    builder.nameControl.setValue('Nombre modificado');
    builder.planForm.markAsDirty();
  }

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PlanEditComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: BASE },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'plan-001' }) } },
        },
      ],
    }).compileComponents();

    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PlanEditComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    http.verify();
  });

  it('toma el id de la ruta cuando no llega como input', async () => {
    await loadPlans();

    expect(component.planId()).toBe('plan-001');
    expect(component.plan()?.name).toBe('Desayuno proteico');
  });

  it('muestra el estado de carga mientras llegan los planes', async () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-state')).not.toBeNull();
    expect(text()).not.toContain('Plan no encontrado');
    await loadPlans();
  });

  it('al guardar navega al detalle del plan actualizado', async () => {
    await loadPlans();

    component.onSaved({ ...PLAN, id: 'plan-777' });

    expect(navigate).toHaveBeenCalledWith(['/dashboard/planes', 'plan-777']);
  });

  it('al cancelar vuelve al detalle del plan', async () => {
    await loadPlans();

    component.onCancel();

    expect(navigate).toHaveBeenCalledWith(['/dashboard/planes', 'plan-001']);
  });

  it('al cancelar un plan inexistente vuelve al dashboard', async () => {
    await loadPlans();
    fixture.componentRef.setInput('id', 'no-existe');
    fixture.detectChanges();

    component.onCancel();

    expect(navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it.each([
    ['con cambios pendientes bloquea', true],
    ['sin cambios no bloquea', false],
  ])('%s el cierre de la pestaña (beforeunload)', async (_caso, dirty) => {
    await loadPlans();
    if (dirty) makeDirty();
    const event = new Event('beforeunload', { cancelable: true });

    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(dirty);
  });

  it('"Seguir editando" resuelve la salida como cancelada', async () => {
    await loadPlans();
    makeDirty();
    const decision = component.confirmDiscardChanges();

    const keepEditing = Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('app-confirm-modal button'),
    ).find(b => b.textContent?.includes('Seguir editando'))!;
    keepEditing.click();

    await expect(decision).resolves.toBe(false);
  });

  it.each([true, false])(
    'si el modal aún no existe usa window.confirm y respeta la respuesta %s',
    async answer => {
      await loadPlans();
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(answer);
      // Simula que la vista todavía no tiene el modal
      Object.defineProperty(component, 'discardModal', { value: () => undefined });

      const decision = component.confirmDiscardChanges();

      expect(confirm).toHaveBeenCalledWith(UNSAVED_CHANGES_MESSAGE);
      expect(decision).toBe(answer);
    },
  );

  it('si el modal falla al abrirse, recurre a window.confirm', async () => {
    await loadPlans();
    vi.spyOn(component.discardModal()!, 'open').mockImplementation(() => {
      throw new Error('dialog no disponible');
    });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);

    const decision = component.confirmDiscardChanges();

    expect(confirm).toHaveBeenCalledOnce();
    expect(decision).toBe(true);
  });

  it('sin formulario en pantalla no reporta cambios pendientes', async () => {
    expect(component.hasUnsavedChanges()).toBe(false);
    await loadPlans();
  });
});
