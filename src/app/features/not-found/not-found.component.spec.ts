import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NotFoundComponent } from './not-found.component';

describe('NotFoundComponent (404)', () => {
  it('muestra el código 404 y enlaces para volver al inicio o al dashboard', async () => {
    await TestBed.configureTestingModule({
      imports: [NotFoundComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(NotFoundComponent);

    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const links = Array.from(element.querySelectorAll('a')).map(a => a.getAttribute('href'));
    expect(element.textContent).toContain('ERROR 404');
    expect(element.querySelector('h1')?.textContent).toContain('Página no encontrada');
    expect(links).toEqual(expect.arrayContaining(['/', '/dashboard']));
  });
});
