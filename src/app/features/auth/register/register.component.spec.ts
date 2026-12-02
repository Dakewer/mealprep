import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { API_BASE_URL } from '../../../core/config/api-base-url.token';
import { expInSeconds, fakeJwt } from '../../../core/testing/fake-jwt';
import { RegisterComponent } from './register.component';

const BASE = 'http://api.test';

describe('RegisterComponent', () => {
  let fixture: ComponentFixture<RegisterComponent>;
  let component: RegisterComponent;
  let http: HttpTestingController;

  function setup(queryParams: Record<string, string> = {}): void {
    TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: BASE },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(queryParams),
            },
          },
        },
      ],
    });

    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture.detectChanges();
  }

  function fillValidForm(): void {
    component.registerForm.setValue({
      name: 'Luis Cacho',
      email: 'luis@deficcitto.com',
      password: 'Password1',
      confirmPassword: 'Password1',
      objective: 'maintenance',
      acceptTerms: true,
    });
  }

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('muestra errores por campo al enviar el formulario vacío y no realiza petición HTTP', async () => {
    setup();

    await component.onSubmit();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('El nombre es obligatorio.');
    expect(text).toContain('El correo es obligatorio.');
    expect(text).toContain('La contraseña es obligatoria.');
    expect(text).toContain('Confirma tu contraseña.');
    expect(text).toContain('Debes aceptar los términos para continuar.');

    const alerts = fixture.nativeElement.querySelectorAll('[role="alert"]');
    expect(alerts.length).toBeGreaterThanOrEqual(5);

    expect(fixture.nativeElement.querySelector('#reg-name')?.getAttribute('aria-describedby')).toBe('reg-name-error');
    expect(fixture.nativeElement.querySelector('#reg-email')?.getAttribute('aria-describedby')).toBe('reg-email-error');
    expect(fixture.nativeElement.querySelector('#reg-password')?.getAttribute('aria-describedby')).toBe('reg-password-error');
    expect(fixture.nativeElement.querySelector('#reg-confirm')?.getAttribute('aria-describedby')).toBe('reg-confirm-error');
    expect(fixture.nativeElement.querySelector('#reg-terms')?.getAttribute('aria-describedby')).toBe('reg-terms-error');
  });

  it('valida formato de correo, longitud/patrón de contraseña y coincidencia de contraseñas', () => {
    setup();

    component.name.setValue('A');
    component.name.markAsTouched();
    component.email.setValue('correo-invalido');
    component.email.markAsTouched();
    component.password.setValue('sololet');
    component.password.markAsTouched();
    component.confirmPassword.setValue('otraClave1');
    component.confirmPassword.markAsTouched();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('El nombre debe tener al menos 2 caracteres.');
    expect(text).toContain('Ingresa un correo válido.');
    expect(text).toContain('Debe tener al menos 8 caracteres.');
    expect(text).toContain('Las contraseñas no coinciden.');

    // 8+ caracteres pero sin número -> error de patrón
    const pwInput = fixture.nativeElement.querySelector('#reg-password') as HTMLInputElement;
    pwInput.value = 'sololetras';
    pwInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Debe incluir al menos una letra y un número.',
    );
  });

  it('deshabilita el botón mientras se procesa el registro y muestra "Creando cuenta…"', async () => {
    setup();
    fillValidForm();
    fixture.detectChanges();

    const submitPromise = component.onSubmit();
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(component.isLoading()).toBe(true);
    expect(submitBtn.disabled).toBe(true);
    expect(submitBtn.getAttribute('aria-busy')).toBe('true');
    expect(submitBtn.textContent).toContain('Creando cuenta…');

    const req = http.expectOne(`${BASE}/auth/register`);
    expect(req.request.method).toBe('POST');
    req.flush(
      {
        token: fakeJwt({ exp: expInSeconds(3600) }),
        user: { id: 'usr-010', name: 'Luis Cacho', email: 'luis@deficcitto.com', role: 'user' },
      },
      { status: 201, statusText: 'Created' },
    );

    await submitPromise;
    fixture.detectChanges();

    expect(component.isLoading()).toBe(false);
    expect(submitBtn.disabled).toBe(false);
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('muestra "Ese correo ya está registrado." cuando la API responde 409', async () => {
    setup();
    fillValidForm();

    const submitPromise = component.onSubmit();
    http
      .expectOne(`${BASE}/auth/register`)
      .flush({ message: 'Ya existe una cuenta con ese correo.' }, { status: 409, statusText: 'Conflict' });

    await submitPromise;
    fixture.detectChanges();

    const apiError = fixture.nativeElement.querySelector('.auth-form__api-error') as HTMLElement | null;
    expect(apiError?.textContent).toContain('Ese correo ya está registrado.');
  });

  it('conserva returnUrl para el enlace a login y redirige a returnUrl al completar el registro', async () => {
    setup({ returnUrl: '/dashboard/planes/plan-002' });
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    expect(component.loginQueryParams()).toEqual({ returnUrl: '/dashboard/planes/plan-002' });

    fillValidForm();
    const submitPromise = component.onSubmit();
    http.expectOne(`${BASE}/auth/register`).flush(
      {
        token: fakeJwt({ exp: expInSeconds(3600) }),
        user: { id: 'usr-011', name: 'Luis Cacho', email: 'luis@deficcitto.com', role: 'user' },
      },
      { status: 201, statusText: 'Created' },
    );

    await submitPromise;
    expect(navSpy).toHaveBeenCalledWith('/dashboard/planes/plan-002');
  });

  it('permite mostrar y ocultar contraseña y confirmación de contraseña', () => {
    setup();
    const pwInput = fixture.nativeElement.querySelector('#reg-password') as HTMLInputElement;
    const confirmInput = fixture.nativeElement.querySelector('#reg-confirm') as HTMLInputElement;

    expect(pwInput.type).toBe('password');
    expect(confirmInput.type).toBe('password');

    component.togglePassword();
    component.toggleConfirmPassword();
    fixture.detectChanges();

    expect(pwInput.type).toBe('text');
    expect(confirmInput.type).toBe('text');
  });
});
