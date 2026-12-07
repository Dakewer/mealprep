import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MacroGoals } from '../../../core/models/app.models';
import { MacroBarsComponent } from './macro-bars.component';

const GOALS: MacroGoals = { calories: 2000, protein: 100, carbs: 200, fat: 50 };

describe('MacroBarsComponent', () => {
  let fixture: ComponentFixture<MacroBarsComponent>;

  function render(totals: MacroGoals, goals: MacroGoals = GOALS) {
    fixture.componentRef.setInput('totals', totals);
    fixture.componentRef.setInput('goals', goals);
    fixture.detectChanges();
    return fixture.componentInstance.rows();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [MacroBarsComponent] }).compileComponents();
    fixture = TestBed.createComponent(MacroBarsComponent);
  });

  it('genera las cuatro filas con su porcentaje de avance', () => {
    const rows = render({ calories: 1000, protein: 25, carbs: 150, fat: 50 });

    expect(rows.map(r => r.label)).toEqual(['Calorías', 'Proteína', 'Carbohidratos', 'Grasas']);
    expect(rows.map(r => r.percent)).toEqual([50, 25, 75, 100]);
    expect(fixture.nativeElement.textContent).toContain('Proteína');
  });

  it('limita el porcentaje a 100 y marca exceso al pasar el 105 % de la meta', () => {
    const rows = render({ calories: 3000, protein: 0, carbs: 0, fat: 0 });

    expect(rows[0].percent).toBe(100);
    expect(rows[0].over).toBe(true);
  });

  it('exactamente en el 105 % todavía no cuenta como exceso (valor límite)', () => {
    const rows = render({ calories: 2100, protein: 106, carbs: 0, fat: 0 });

    expect(rows[0].over).toBe(false);
    expect(rows[1].over).toBe(true);
  });

  it('con metas en cero evita dividir entre cero', () => {
    const zero: MacroGoals = { calories: 0, protein: 0, carbs: 0, fat: 0 };

    const rows = render({ calories: 500, protein: 10, carbs: 10, fat: 10 }, zero);

    expect(rows.every(r => r.percent === 0 && !r.over)).toBe(true);
  });
});
