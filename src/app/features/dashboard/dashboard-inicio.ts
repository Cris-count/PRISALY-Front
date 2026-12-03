import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AvisoAccesoPersonal } from '../autenticacion/aviso-acceso-personal';
import { AdministracionM1Api, PaginaUsuarios } from '../academico/administracion-m1.api';
import { MAPEO_RUTAS_PERSONAL } from '../autenticacion/m1-mapeo-rutas';
import { M1_PERSONAL_LOCAL } from '../autenticacion/m1-personal-http';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { Aviso } from '../../shared/ui/aviso';
import { NAVEGACION_PRESENTACION, seccionesPorRol } from './navegacion-rol';

/** Cifra honesta de una página del directorio: exacta si no hay más, «Más de N» si la hay. */
export function cifraDirectorio(pagina: PaginaUsuarios): string {
  return pagina.hayMas ? `Más de ${pagina.items.length}` : String(pagina.items.length);
}

interface ResumenAdministrativo {
  readonly docentes: string;
  readonly estudiantes: string;
  /** Solo cuando el directorio docente se leyó completo; si no, no se presenta. */
  readonly pendientes: number | null;
}

const TONOS = ['azul', 'luz', 'naranja', 'institucional'] as const;

@Component({
  selector: 'app-dashboard-inicio',
  imports: [RouterLink, AvisoAccesoPersonal, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard-inicio.html',
  styleUrl: './dashboard-inicio.css',
})
export class DashboardInicio {
  protected readonly identidad = computed(() => {
    const e = this.sesion?.estado();
    return e?.tipo === 'valida' ? e.identidad : null;
  });
  protected readonly sinPermisos = computed(() => {
    const u = this.identidad();
    return !!u && u.rol !== 'ADMINISTRADOR' && this.secciones().length === 0;
  });
  protected readonly descripcion = computed(() => {
    const u = this.identidad();
    if (!u) return 'Tus herramientas académicas, en un solo lugar.';
    return u.rol === 'ADMINISTRADOR'
      ? 'Gestiona usuarios, roles y el acceso a la plataforma académica.'
      : 'Crea casos, programa sesiones y acompaña el aprendizaje de tus estudiantes.';
  });
  /**
   * DC-UX-LIVING-MASTER-01 (V4): resumen con datos reales del directorio (`GET /v1/admin/usuarios`,
   * primera página). Si la consulta falla no se muestra ninguna cifra: nunca se inventan.
   */
  protected readonly resumen = signal<ResumenAdministrativo | null>(null);
  protected readonly iconos = {
    docentes:
      'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M19 8v6M22 11h-6',
    estudiantes: 'M2 9 12 4l10 5-10 5L2 9M6 11v6c4 3 8 3 12 0v-6M22 9v8',
    pendientes: 'M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  };

  private readonly sesion = inject(M1_PERSONAL_LOCAL) ? inject(SesionPersonalM1) : null;
  private readonly mapeo = inject(MAPEO_RUTAS_PERSONAL);
  /** DC-FE-UX-ROLES-24: mismas secciones que el menú lateral según la identidad de `/me`. */
  protected readonly secciones = computed(() =>
    this.sesion ? seccionesPorRol(this.sesion.estado(), this.mapeo) : NAVEGACION_PRESENTACION,
  );
  /**
   * FE-UX-04B: accesos principales del Inicio. Para el administrador, la gestión de usuarios se desdobla en sus tres
   * vistas reales (Docentes, Estudiantes, Roles y permisos), que abren su pestaña con `?vista=`. El menú lateral no
   * cambia y no se añade ninguna ruta ni permiso: solo enlaces a la misma página ya autorizada.
   */
  protected readonly accesos = computed<readonly AccesoInicio[]>(() =>
    this.secciones().flatMap((s) =>
      this.identidad()?.rol === 'ADMINISTRADOR' && s.ruta === 'usuarios-docentes'
        ? VISTAS_ADMINISTRACION.map((v) => ({ ...s, ...v, ruta: s.ruta }))
        : [{ ...s, vista: null }],
    ),
  );

  constructor() {
    if (this.identidad()?.rol === 'ADMINISTRADOR') this.cargarResumen();
  }

  protected tono(indice: number): string {
    return TONOS[indice % TONOS.length];
  }

  private cargarResumen(): void {
    const api = inject(AdministracionM1Api);
    forkJoin({
      docentes: api.buscarUsuarios('', 'DOCENTE'),
      estudiantes: api.buscarUsuarios('', 'ESTUDIANTE'),
    })
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe({
        next: ({ docentes, estudiantes }) =>
          this.resumen.set({
            docentes: cifraDirectorio(docentes),
            estudiantes: cifraDirectorio(estudiantes),
            pendientes: docentes.hayMas
              ? null
              : docentes.items.filter((u) => !u.credencialPersonalConfigurada).length,
          }),
        error: () => this.resumen.set(null),
      });
  }
}

interface AccesoInicio {
  readonly ruta: string;
  readonly titulo: string;
  readonly descripcion: string;
  readonly icono: string;
  readonly vista: 'docentes' | 'estudiantes' | 'permisos' | null;
}

const VISTAS_ADMINISTRACION: readonly Omit<AccesoInicio, 'ruta'>[] = [
  {
    vista: 'docentes',
    titulo: 'Docentes',
    descripcion: 'Registra docentes, consulta su estado y gestiona su activación.',
    icono:
      'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M19 8v6M22 11h-6',
  },
  {
    vista: 'estudiantes',
    titulo: 'Estudiantes',
    descripcion: 'Consulta las cuentas de estudiantes y su acceso por código.',
    icono: 'M2 9 12 4l10 5-10 5L2 9M6 11v6c4 3 8 3 12 0v-6M22 9v8',
  },
  {
    vista: 'permisos',
    titulo: 'Roles y permisos',
    descripcion: 'Consulta los roles y asigna permisos a cada cuenta.',
    icono: 'M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3zM9 12l2 2 4-4',
  },
];
