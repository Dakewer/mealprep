import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RippleDirective } from '../../shared/directives/ripple.directive';

type StatIcon = 'users' | 'chart' | 'star' | 'target';
type FeatureIcon = 'utensils' | 'clock' | 'wallet' | 'cart' | 'sliders' | 'grid';
type StepIcon = 'clipboard' | 'calendar' | 'bag';

interface Feature {
  icon: FeatureIcon;
  title: string;
  description: string;
}

interface Step {
  number: string;
  icon: StepIcon;
  title: string;
  description: string;
}

interface Testimonial {
  initials: string;
  name: string;
  role: string;
  quote: string;
  rating: number;
  color: string;
}

interface Stat {
  value: string;
  label: string;
  icon: StatIcon;
}

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [RouterLink, RippleDirective],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LandingComponent {
  // ── Datos estáticos de demostración ───────────────────────

  readonly stats: Stat[] = [
    { value: '1,200+', label: 'Usuarios activos', icon: 'users' },
    { value: '50K+',   label: 'Planes generados', icon: 'chart' },
    { value: '98%',    label: 'Satisfacción',     icon: 'star' },
    { value: '0 kcal', label: 'Error promedio',   icon: 'target' },
  ];

  readonly features: Feature[] = [
    {
      icon: 'utensils',
      title: 'Come rico sin complicaciones',
      description:
        'Olvídate de dietas extremas o aburridas. Diseña comidas deliciosas y balanceadas que se adapten a tu ritmo de vida real.',
    },
    {
      icon: 'clock',
      title: 'Ahorra horas cada semana',
      description:
        'Deja de preguntarte "¿qué cocino hoy?". Organiza tus comidas con anticipación y recupera tu tiempo libre.',
    },
    {
      icon: 'wallet',
      title: 'Cero comida desperdiciada',
      description:
        'Compra únicamente las cantidades exactas que vas a consumir. Cuida tu bolsillo y dile adiós a los ingredientes olvidados en el refrigerador.',
    },
    {
      icon: 'cart',
      title: 'Lista de compras al instante',
      description:
        'Genera automáticamente tu lista de compras organizada para el supermercado. Marca los productos conforme los pones en tu carrito.',
    },
    {
      icon: 'sliders',
      title: 'Control simple de porciones',
      description:
        'Ajusta lo que comes con controles visuales e intuitivos. Sin cálculos matemáticos raros ni fórmulas difíciles de entender.',
    },
    {
      icon: 'grid',
      title: 'Comidas variadas y prácticas',
      description:
        'Combina tus alimentos e ingredientes favoritos para que disfrutes cada comida sin caer en la monotonía.',
    },
  ];

  readonly steps: Step[] = [
    {
      number: '01',
      icon: 'clipboard',
      title: 'Cuéntanos tu meta',
      description:
        'Ingresa tus datos básicos y lo que buscas lograr: comer más sano, mantenerte en tu peso o tener más energía durante el día.',
    },
    {
      number: '02',
      icon: 'calendar',
      title: 'Arma tu menú de la semana',
      description:
        'Elige tus ingredientes favoritos y ajusta tus comidas de forma visual con sliders intuitivos que calculan todo por ti.',
    },
    {
      number: '03',
      icon: 'bag',
      title: 'Haz el súper y disfruta',
      description:
        'Descarga tu lista de compras exacta con un clic. Cocina una o dos veces por semana y ten tus comidas listas sin estrés.',
    },
  ];

  readonly testimonials: Testimonial[] = [
    {
      initials: 'SV',
      name: 'Sofía Valenzuela',
      role: 'Mamá y profesionista',
      quote:
        'Trabajo todo el día y siempre terminaba pidiendo delivery. Con Deficcitto resuelvo mis comidas de lunes a viernes en un par de horas el domingo. ¡Ahorro tiempo y dinero!',
      rating: 5,
      color: '#15803d',
    },
    {
      initials: 'MT',
      name: 'Miguel Ángel Torres',
      role: 'Trabajador remoto',
      quote:
        'Siempre compraba cosas en el supermercado que terminaban echándose a perder. La lista de compras exacta me redujo el gasto un 30% y ahora como mucho mejor.',
      rating: 5,
      color: '#c2410c',
    },
    {
      initials: 'MG',
      name: 'Mariana Gómez',
      role: 'Estudiante universitaria',
      quote:
        'Pensaba que comer bien era carísimo y complicado. La app me enseñó a armar platos equilibrados con comida normal de todos los días y sin pasar hambre.',
      rating: 5,
      color: '#1d4ed8',
    },
    {
      initials: 'DH',
      name: 'David Herrera',
      role: 'Oficinista',
      quote:
        'Bajé 6 kilos en dos meses sin sentir que estaba a dieta. Saber exactamente qué porciones servirme sin complicarme la vida fue la clave.',
      rating: 5,
      color: '#7e22ce',
    },
  ];

  // ── UI state ───────────────────────────────────────────────

  /** Valores demo del hero macro-card */
  readonly proteinPercent = signal(72);
  readonly carbsPercent   = signal(58);
  readonly fatPercent     = signal(45);

  readonly starSlots = [1, 2, 3, 4, 5] as const;

  getStars(rating: number): number[] {
    return this.starSlots.slice(0, rating);
  }
}
