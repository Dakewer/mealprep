import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ConfirmModalComponent } from './confirm-modal.component';

describe('ConfirmModalComponent', () => {
  let fixture: ComponentFixture<ConfirmModalComponent>;
  let component: ConfirmModalComponent;
  let dialog: HTMLDialogElement;
  let confirmedSpy: ReturnType<typeof vi.fn<() => void>>;
  let cancelledSpy: ReturnType<typeof vi.fn<() => void>>;

  const buttons = (): HTMLButtonElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll('button'));
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  /** Rectángulo fijo del diálogo: jsdom no calcula posiciones reales. */
  function mockDialogRect(): void {
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(
      { left: 100, right: 300, top: 100, bottom: 300 } as DOMRect,
    );
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ConfirmModalComponent] }).compileComponents();
    fixture = TestBed.createComponent(ConfirmModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    dialog = fixture.nativeElement.querySelector('dialog');
    // Mocks de la API nativa de <dialog>
    dialog.showModal = vi.fn();
    dialog.close = vi.fn();

    confirmedSpy = vi.fn<() => void>();
    cancelledSpy = vi.fn<() => void>();
    component.confirmed.subscribe(confirmedSpy);
    component.cancelled.subscribe(cancelledSpy);
  });

  it('open() sin nombre muestra el mensaje configurado', () => {
    fixture.componentRef.setInput('message', 'Mensaje personalizado');

    component.open();
    fixture.detectChanges();

    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(text()).toContain('Mensaje personalizado');
  });

  it('open(nombre) incluye el nombre del elemento y reinicia el estado de proceso', () => {
    component.isProcessing.set(true);

    component.open('Cena ligera');
    fixture.detectChanges();

    expect(component.isProcessing()).toBe(false);
    expect(fixture.nativeElement.querySelector('.item-name').textContent).toContain('Cena ligera');
  });

  it('usa el atributo "open" si el navegador no soporta showModal() ni close()', () => {
    Object.assign(dialog, { showModal: undefined, close: undefined });

    component.open();
    expect(dialog.hasAttribute('open')).toBe(true);

    component.close();
    expect(dialog.hasAttribute('open')).toBe(false);
  });

  it('el botón de confirmar emite "confirmed" y bloquea ambos botones', () => {
    buttons()[1].click();
    fixture.detectChanges();

    expect(confirmedSpy).toHaveBeenCalledOnce();
    expect(cancelledSpy).not.toHaveBeenCalled();
    expect(buttons().every(b => b.disabled)).toBe(true);
    expect(text()).toContain('Eliminando...');
  });

  it('el botón de cancelar cierra el diálogo y emite "cancelled"', () => {
    buttons()[0].click();

    expect(dialog.close).toHaveBeenCalledOnce();
    expect(cancelledSpy).toHaveBeenCalledOnce();
    expect(confirmedSpy).not.toHaveBeenCalled();
  });

  it('la tecla Escape (evento cancel) evita el cierre nativo y cancela', () => {
    const event = new Event('cancel', { cancelable: true });

    dialog.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(cancelledSpy).toHaveBeenCalledOnce();
  });

  it.each([
    ['a la izquierda', 50, 200],
    ['a la derecha', 350, 200],
    ['arriba', 200, 50],
    ['abajo', 200, 350],
  ])('un clic fuera del diálogo (%s) lo cierra', (_lado, clientX, clientY) => {
    mockDialogRect();

    component.onBackdropClick({ clientX, clientY } as MouseEvent);

    expect(cancelledSpy).toHaveBeenCalledOnce();
  });

  it('un clic dentro del diálogo no lo cierra', () => {
    mockDialogRect();

    component.onBackdropClick({ clientX: 200, clientY: 200 } as MouseEvent);

    expect(cancelledSpy).not.toHaveBeenCalled();
  });

  it('mientras procesa, un clic fuera no cierra el diálogo', () => {
    mockDialogRect();
    component.onConfirm();

    component.onBackdropClick({ clientX: 0, clientY: 0 } as MouseEvent);

    expect(cancelledSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['danger', 'btn--danger'],
    ['warning', 'btn--primary'],
  ])('la variante "%s" aplica la clase %s al botón de confirmar', (variant, cssClass) => {
    fixture.componentRef.setInput('variant', variant);

    fixture.detectChanges();

    expect(buttons()[1].classList).toContain(cssClass);
  });
});
