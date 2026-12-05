import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ForbiddenComponent } from './forbidden.component';

describe('ForbiddenComponent (403)', () => {
  it('explica que el acceso está denegado y ofrece volver al dashboard o al inicio', async () => {
    await TestBed.configureTestingModule({
      imports: [ForbiddenComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(ForbiddenComponent);

    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const links = Array.from(element.querySelectorAll('a')).map(a => a.getAttribute('href'));
    expect(element.querySelector('h1')?.textContent).toContain('Acceso denegado');
    expect(links).toEqual(expect.arrayContaining(['/dashboard', '/']));
  });
});
