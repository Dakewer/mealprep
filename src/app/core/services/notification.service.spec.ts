import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { NotificationService, NotificationType } from './notification.service';

describe('NotificationService', () => {
  let service: NotificationService;

  beforeEach(() => {
    vi.useFakeTimers();
    service = TestBed.inject(NotificationService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each<[NotificationType, string]>([
    ['success', '¡Listo!'],
    ['error', 'Error'],
    ['warning', 'Aviso'],
    ['info', 'Información'],
  ])('%s() crea un aviso con el título por defecto "%s"', (type, title) => {
    service[type]('Mensaje de prueba');

    expect(service.notifications()).toEqual([
      expect.objectContaining({ type, title, message: 'Mensaje de prueba', duration: 4500 }),
    ]);
  });

  it('permite reemplazar el título por defecto', () => {
    service.success('Guardado', 'Plan');

    expect(service.notifications()[0].title).toBe('Plan');
  });

  it('show() usa el tipo "info" por defecto y devuelve un id distinto por aviso', () => {
    const first = service.show('uno');
    const second = service.show('dos');

    expect(first).not.toBe(second);
    expect(service.notifications().map(n => n.type)).toEqual(['info', 'info']);
  });

  it('descarta el aviso solo cuando se cumple su duración (caso borde)', () => {
    service.show('temporal', 'info', undefined, 1000);

    vi.advanceTimersByTime(999);
    expect(service.notifications().length).toBe(1);

    vi.advanceTimersByTime(1);
    expect(service.notifications().length).toBe(0);
  });

  it('con duración 0 el aviso permanece hasta que se cierra a mano', () => {
    const id = service.show('persistente', 'warning', 'Ojo', 0);

    vi.advanceTimersByTime(60_000);
    expect(service.notifications().length).toBe(1);

    service.dismiss(id);
    expect(service.notifications().length).toBe(0);
  });

  it('dismiss() quita únicamente el aviso indicado e ignora ids desconocidos', () => {
    const first = service.show('uno');
    service.show('dos');

    service.dismiss('no-existe');
    expect(service.notifications().length).toBe(2);

    service.dismiss(first);
    expect(service.notifications().map(n => n.message)).toEqual(['dos']);
  });

  it('dismissAll() vacía la lista', () => {
    service.info('uno');
    service.error('dos');

    service.dismissAll();

    expect(service.notifications()).toEqual([]);
  });
});
