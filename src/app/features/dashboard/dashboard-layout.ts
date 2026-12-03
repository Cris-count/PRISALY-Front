import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';
import { M1_PERSONAL_LOCAL } from '../autenticacion/m1-personal-http';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { VigilanciaAccesoPersonal } from '../autenticacion/vigilancia-acceso-personal';
import { EstadoAccesoPersonalPanel } from '../autenticacion/estado-acceso-personal';
import { EstadoVerificacionAcceso } from '../autenticacion/estado-verificacion-acceso';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map, tap } from 'rxjs';
import { MAPEO_RUTAS_PERSONAL } from '../autenticacion/m1-mapeo-rutas';
import { SesionEstudianteDemo } from '../autenticacion/acceso-estudiante-demo';
import { PARAM_CASO, PARAM_SESION, uuidDeParametro } from '../academico/contexto-recorrido';
import { Avatar } from '../../shared/ui/avatar';
import { Aviso } from '../../shared/ui/aviso';
import {
  hayRutasHabilitadas,
  NAVEGACION_ESTUDIANTE,
  NAVEGACION_PRESENTACION,
  seccionesPorRol,
} from './navegacion-rol';

@Component({
  selector: 'app-dashboard-layout',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    EstadoAccesoPersonalPanel,
    EstadoVerificacionAcceso,
    Avatar,
    Aviso,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard-layout.html',
  // DC-UX-LIVING-02 (V3): la estructura visual vive en `styles/living/estructura.css`; aquí solo
  // quedan las variables heredadas por los módulos (`--t-*`, `--p-*`, `--vista-*`).
  styleUrls: ['./dashboard-tipografia.css', './dashboard-identidad.css'],
})
export class DashboardLayout {
  /** Icono común de salida (cerrar sesión / salir de la demostración). */
  protected readonly iconoSalir =
    'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11';
  /**
   * Rol legible del usuario autenticado, a partir del rol exacto de `/me` (no se infiere de nombre
   * ni correo). Cualquier otro rol de personal se presenta de forma genérica.
   */
  protected readonly rolVisible = computed(() => {
    const e = this.sesion?.estado();
    if (e?.tipo !== 'valida') return '';
    return e.identidad.rol === 'ADMINISTRADOR'
      ? 'Administración'
      : e.identidad.rol === 'DOCENTE'
        ? 'Docente'
        : 'Personal académico';
  });
  protected readonly qaPersonal = inject(M1_PERSONAL_LOCAL);
  protected readonly sesion = this.qaPersonal ? inject(SesionPersonalM1) : null;
  /** I-08: garantiza la vigilancia también en pantallas sin guard de sección (Inicio, perfil). */
  private readonly vigilancia = this.qaPersonal ? inject(VigilanciaAccesoPersonal) : null;
  private readonly destroyRef = inject(DestroyRef);
  protected cerrarSesion(): void {
    this.sesion
      ?.cerrarSesion()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (estado) => {
          if (estado.tipo === 'cierre-confirmado') void this.router.navigateByUrl('/login');
        },
        error: () => {}, // El servicio conserva el estado seguro; no afirma revocación remota.
      });
  }

  protected mostrarContenido(): boolean {
    // El recorrido estudiantil sigue siendo demostrativo; no usa autoridad de personal.
    return (
      !this.qaPersonal ||
      this.ruta.firstChild?.snapshot.routeConfig?.path === 'estudiante' ||
      this.sesion?.estado().tipo === 'valida'
    );
  }
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly consulta = toSignal(this.ruta.queryParamMap);
  protected parametrosDocentes(ruta: string): Record<string, string> {
    const estado = this.sesion?.estado();
    if (estado?.tipo !== 'valida') return {};
    if (!['casos-academicos', 'rubricas', 'sesiones', 'convocatorias'].includes(ruta)) return {};
    const parametros: Record<string, string> = {};
    for (const nombre of [PARAM_CASO, PARAM_SESION]) {
      const id = uuidDeParametro(this.consulta()?.get(nombre));
      if (id) parametros[nombre] = id;
    }
    return parametros;
  }
  private readonly botonMenu = viewChild<ElementRef<HTMLButtonElement>>('botonMenu');
  private readonly mapeo = inject(MAPEO_RUTAS_PERSONAL);
  /** DC-FE-UX-ROLES-24: banner técnico solo en QA ordinario (sin rutas efectivamente habilitadas). */
  protected readonly avisoTecnicoQa = this.qaPersonal && !hayRutasHabilitadas(this.mapeo);
  /** Menú por rol efectivo de `/me`; se vacía al cerrar sesión o cambiar de identidad. */
  protected readonly secciones = computed(() =>
    this.sesion ? seccionesPorRol(this.sesion.estado(), this.mapeo) : NAVEGACION_PRESENTACION,
  );
  protected readonly menuAbierto = signal(false);
  protected readonly menuContraido = signal(false);
  protected readonly titulo = toSignal(
    this.router.events.pipe(
      filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
      tap(() => this.cerrarMenu()),
      map(() => (this.ruta.firstChild?.snapshot?.data['titulo'] as string) ?? 'Inicio'),
    ),
    { initialValue: (this.ruta.firstChild?.snapshot?.data['titulo'] as string) ?? 'Inicio' },
  );

  /** Ruta hija activa (p. ej. `estudiante`). */
  private readonly rutaHija = toSignal(
    this.router.events.pipe(
      filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
      map(() => this.ruta.firstChild?.snapshot?.routeConfig?.path ?? ''),
    ),
    { initialValue: this.ruta.firstChild?.snapshot?.routeConfig?.path ?? '' },
  );
  /**
   * DC-FE-UX-ROLES-24: en «Mi espacio de aprendizaje» sin sesión de personal válida, el menú
   * lateral muestra solo las opciones estudiantiles (demostración, sin sesión M1).
   */
  protected readonly espacioEstudiante = computed(
    () =>
      this.sesion?.estado().tipo !== 'valida' &&
      (this.rutaHija() === 'estudiante' ||
        (this.rutaHija() === 'perfil' && this.estudianteDemo.activa() !== null)),
  );
  protected readonly opcionesEstudiante = NAVEGACION_ESTUDIANTE;
  /** Sesión estudiantil demostrativa (solo memoria, solo entorno demo; no es M1). */
  protected readonly estudianteDemo = inject(SesionEstudianteDemo);

  protected salirDemoEstudiante(): void {
    this.estudianteDemo.cerrar();
    void this.router.navigateByUrl('/login');
  }

  protected irASeccion(ancla: string): void {
    document.getElementById(ancla)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  @HostListener('document:keydown.escape')
  protected cerrarMenu(): void {
    if (!this.menuAbierto()) return;
    this.menuAbierto.set(false);
    this.botonMenu()?.nativeElement.focus({ preventScroll: true });
  }
}
