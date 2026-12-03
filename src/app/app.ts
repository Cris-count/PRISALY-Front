import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { DEMOSTRACIONES_HABILITADAS } from './features/autenticacion/entorno-demostracion';
import { AmbienteVisual } from './shared/ui/ambiente-visual';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly router = inject(Router);

  constructor() {
    // DC-UX-LIVING-02 (V3): pausa de efectos con la pestaña oculta y ahorro gráfico en el simulador.
    inject(AmbienteVisual).iniciar();
  }
  /** H-58-01: identificación visible cuando el build es el entorno de demostración. */
  protected readonly entornoDemostracion = inject(DEMOSTRACIONES_HABILITADAS) === true;
  /**
   * Rutas con su propia cabecera institucional: sin la barra global ni el límite de 80rem. DC-SIM-UX-03-R1: el portal
   * del estudiante y el simulador 3D (OBS-02.1, OBS-04.2) dejan de mostrar dos cabeceras y el visor usa todo el ancho.
   */
  private pantallaCompleta(url: string): boolean {
    const ruta = url.split(/[?#]/)[0];
    return (
      ruta === '/' || ruta === '/login' || ruta === '/dashboard' || ruta.startsWith('/dashboard/') ||
      ruta === '/estudiante/portal' || ruta === '/simulador-unreal' ||
      // DC-UX-LIVING-02 (V3): escena de acceso unificada, sin la barra global.
      ruta === '/estudiante/acceso' || ruta === '/activacion-docente' || ruta === '/acceso-estudiante'
    );
  }

  protected readonly esPantallaCompleta = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => this.pantallaCompleta(event.urlAfterRedirects)),
    ),
    { initialValue: this.pantallaCompleta(this.router.url) },
  );
}
