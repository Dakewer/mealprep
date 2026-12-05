import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../../../core/services/auth.service';
import { RegisterComponent } from './register.component';

const VALID_FORM = {
  name: 'Ana López',
  email: 'ana@test.com',
  password: 'Clave12345',
  confirmPassword: 'Clave12345',
  objective: 'deficit' as const,
  acceptTerms: true,
};

describe('RegisterComponent', () => {
  let fixture: ComponentFixture<RegisterComponent>;
  let component: RegisterComponent;
  let queryParams: Record<string, string>;
  /** Mock de AuthService: no se hace ninguna petición HTTP real. */
  let auth: {
    isLoading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    register: ReturnType<typeof vi.fn>;
  };
  let navigate: ReturnType<typeof vi.spyOn>;

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  async function create(params: Record<string, string> = {}): Promise<void> {
    queryParams = params;
    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        {
          provide: ActivatedRoute,
          useFactory: () => ({ snapshot: { queryParamMap: convertToParamMap(queryParams) } }),
        },
      ],
    }).compileComponents();

    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    auth = {
      isLoading: signal(false),
      error: signal<string | null>(null),
      register: vi.fn().mockResolvedValue(true),
    };
  });

  it('inicia con el objetivo "maintenance" y el formulario inválido', async () => {
    await create();

    expect(component.registerForm.controls.objective.value).toBe('maintenance');
    expect(component.registerForm.invalid).toBe(true);
  });

  it('al enviar vacío muestra los errores y no llama al servicio', async () => {
    await create();

    await component.onSubmit();
    fixture.detectChanges();

    expect(auth.register).not.toHaveBeenCalled();
    expect(text()).toContain('El nombre es obligatorio.');
    expect(text()).toContain('El correo es obligatorio.');
    expect(text()).toContain('La contraseña es obligatoria.');
    expect(text()).toContain('Confirma tu contraseña.');
    expect(text()).toContain('Debes aceptar los términos para continuar.');
  });

  it.each([
    ['name', 'A', 'El nombre debe tener al menos 2 caracteres.'],
    ['name', 'a'.repeat(61), 'El nombre no puede superar los 60 caracteres.'],
    ['email', 'correo-sin-arroba', 'Ingresa un correo válido.'],
    ['password', 'ab1', 'Debe tener al menos 8 caracteres.'],
    ['password', 'sololetras', 'Debe incluir al menos una letra y un número.'],
  ] as const)('valida el campo %s con el valor "%s"', async (field, value, message) => {
    await create();
    const control = component.registerForm.controls[field];

    control.setValue(value);
    control.markAsTouched();
    fixture.detectChanges();

    expect(control.invalid).toBe(true);
    expect(text()).toContain(message);
  });

  it('detecta contraseñas que no coinciden', async () => {
    await create();
    component.registerForm.setValue({ ...VALID_FORM, confirmPassword: 'Distinta123' });

    await component.onSubmit();
    fixture.detectChanges();

    expect(component.isPasswordMismatch()).toBe(true);
    expect(text()).toContain('Las contraseñas no coinciden.');
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('con datos válidos registra la cuenta y navega al dashboard', async () => {
    await create();
    component.registerForm.setValue(VALID_FORM);

    await component.onSubmit();

    expect(auth.register).toHaveBeenCalledWith(VALID_FORM);
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

  it('si el registro falla no navega', async () => {
    auth.register.mockResolvedValue(false);
    await create();
    component.registerForm.setValue(VALID_FORM);

    await component.onSubmit();

    expect(navigate).not.toHaveBeenCalled();
  });

  it('ignora un segundo envío mientras la petición está en curso', async () => {
    await create();
    component.registerForm.setValue(VALID_FORM);
    auth.isLoading.set(true);
    fixture.detectChanges();

    await component.onSubmit();

    expect(auth.register).not.toHaveBeenCalled();
    expect(text()).toContain('Creando cuenta…');
  });

  it('respeta un returnUrl interno y lo conserva en el enlace a iniciar sesión', async () => {
    await create({ returnUrl: '/dashboard/planes/plan-1' });
    component.registerForm.setValue(VALID_FORM);

    await component.onSubmit();

    expect(component.loginQueryParams()).toEqual({ returnUrl: '/dashboard/planes/plan-1' });
    expect(navigate).toHaveBeenCalledWith('/dashboard/planes/plan-1');
  });

  it.each(['https://sitio-malicioso.test', '//sitio-malicioso.test'])(
    'rechaza el returnUrl externo "%s" (redirección abierta)',
    async returnUrl => {
      await create({ returnUrl });
      component.registerForm.setValue(VALID_FORM);

      await component.onSubmit();

      expect(component.loginQueryParams()).toBeNull();
      expect(navigate).toHaveBeenCalledWith('/dashboard');
    },
  );

  it.each([
    ['Ya existe una cuenta con ese correo.', 'Ese correo ya está registrado.'],
    ['El servidor tuvo un problema.', 'El servidor tuvo un problema.'],
  ])('muestra el error de la API "%s" como "%s"', async (apiMessage, shown) => {
    await create();

    auth.error.set(apiMessage);
    fixture.detectChanges();

    expect(component.error()).toBe(shown);
    expect(text()).toContain(shown);
  });

  it.each([
    ['', 0],
    ['abcdefgh', 1],
    ['Abcdefgh', 2],
    ['Abcdefg1', 3],
    ['Abcdef1!', 4],
  ])('calcula la fortaleza de "%s" como %i', async (password, score) => {
    await create();
    component.password.setValue(password);

    expect(component.passwordStrength()).toBe(score);
  });

  it('los botones del ojo muestran y ocultan cada contraseña por separado', async () => {
    await create();
    const toggles = fixture.nativeElement.querySelectorAll('.form-input-action');

    toggles[0].click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#reg-password').type).toBe('text');
    expect(fixture.nativeElement.querySelector('#reg-confirm').type).toBe('password');

    toggles[1].click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#reg-confirm').type).toBe('text');
  });
});
