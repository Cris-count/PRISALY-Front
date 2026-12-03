import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { aFalloAcademico, mensajeFallo } from './academico-http';
import { CAPACIDADES_DC99 } from './capacidades-dc99';
import { EstudiantePersonal, EstudiantesPersonalApi } from './estudiantes-personal.api';
import { accesoEstudianteHabilitado, textoAccesoEstudiante } from './panel-estudiantes-m1';
import { inicialesNombre } from './panel-administracion-m1';

type Aviso = { tipo: 'exito' | 'error' | 'info'; texto: string } | null;

/** Mensaje de interfaz para un fallo de `/v1/personal/estudiantes`; no reproduce el del servidor. */
export function mensajeFalloEstudiantesDocente(e: unknown): string {
  const fallo = aFalloAcademico(e);
  let detalle: string;
  if (fallo.estado === 404 && fallo.codigo === null) {
    detalle =
      'El servidor de este entorno todavía no ofrece la gestión de estudiantes para docentes.';
  } else if (fallo.codigo === 'DUPLICATE_EMAIL') {
    detalle = 'Ya existe una cuenta con ese correo. Búscala por correo para seleccionarla.';
  } else if (fallo.codigo === 'FORBIDDEN') {
    detalle =
      'Tu cuenta no puede consultar estudiantes: se requiere un administrador o un docente activo con permiso para gestionar sesiones.';
  } else if (fallo.codigo === 'STUDENT_ROLE_NOT_CONFIGURED' || fallo.codigo === 'ROLE_NOT_FOUND') {
    detalle = 'El rol ESTUDIANTE no está configurado en el servidor.';
  } else {
    detalle = mensajeFallo(fallo);
  }
  return `${detalle}${fallo.estado > 0 ? ` (HTTP ${fallo.estado})` : ''}`;
}

/**
 * DC-CIERRE-DOCENTE-01 · Estudiantes del espacio docente: buscar por nombre o correo, registrar y,
 * en modo selección, elegir uno o varios para convocarlos. Los identificadores se manejan aquí y
 * nunca se piden ni se muestran al docente. El Backend decide permisos y duplicados.
 */
@Component({
  selector: 'app-panel-estudiantes-docente',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './panel-estudiantes-docente.html',
  styleUrls: ['./panel-academico.css', './panel-academico-tablas.css'],
})
export class PanelEstudiantesDocente {
  /** Modo selección (Convocatorias): casillas y salida `seleccion`. */
  readonly seleccionable = input(false);
  /** Estudiantes ya convocados en la sesión: se muestran pero no se pueden volver a elegir. */
  readonly excluidos = input<readonly string[]>([]);
  readonly seleccion = output<readonly EstudiantePersonal[]>();

  private readonly api = inject(EstudiantesPersonalApi);
  private readonly sesion = inject(SesionPersonalM1);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly habilitada = inject(CAPACIDADES_DC99).altaEstudiantes;
  protected readonly sesionValida = computed(() => this.sesion.estado().tipo === 'valida');
  protected readonly resultados = signal<readonly EstudiantePersonal[] | null>(null);
  protected readonly elegidos = signal<ReadonlyMap<string, EstudiantePersonal>>(new Map());
  protected readonly ocupado = signal(false);
  protected readonly aviso = signal<Aviso>(null);
  protected readonly mostrarAlta = signal(false);
  protected readonly textoAcceso = textoAccesoEstudiante;
  protected readonly accesoHabilitado = accesoEstudianteHabilitado;
  protected readonly iniciales = inicialesNombre;
  protected readonly totalElegidos = computed(() => this.elegidos().size);

  protected readonly formBusqueda = new FormGroup({
    q: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.maxLength(100),
        (c) => (String(c.value ?? '').trim().length < 2 ? { corto: true } : null),
      ],
    }),
  });

  protected readonly formAlta = new FormGroup({
    nombre: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(150),
        (c) => (typeof c.value === 'string' && c.value.trim() === '' ? { texto: true } : null),
      ],
    }),
    correo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(255)],
    }),
  });

  protected buscar(): void {
    this.formBusqueda.markAllAsTouched();
    if (!this.habilitada || this.formBusqueda.invalid || this.ocupado()) return;
    this.iniciar();
    this.api
      .buscar(this.formBusqueda.controls.q.value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.resultados.set(lista);
          this.terminar(
            lista.length === 0
              ? {
                  tipo: 'info',
                  texto: 'No hay estudiantes que coincidan. Puedes registrarlo abajo.',
                }
              : null,
          );
        },
        error: (e: unknown) =>
          this.terminar({ tipo: 'error', texto: mensajeFalloEstudiantesDocente(e) }),
      });
  }

  protected registrar(): void {
    this.formAlta.markAllAsTouched();
    if (!this.habilitada || this.formAlta.invalid || this.ocupado()) return;
    this.iniciar();
    this.api
      .registrar(this.formAlta.getRawValue())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (e) => {
          this.formAlta.reset();
          this.mostrarAlta.set(false);
          // El registrado aparece en la lista (y, en modo selección, ya elegido).
          this.resultados.update((l) => [
            e,
            ...(l ?? []).filter((x) => x.idEstudiante !== e.idEstudiante),
          ]);
          if (this.seleccionable()) this.alternar(e, true);
          this.terminar({
            tipo: 'exito',
            texto: `${e.nombre} registrado. ${textoAccesoEstudiante(e.estado)}`,
          });
        },
        error: (e: unknown) =>
          this.terminar({ tipo: 'error', texto: mensajeFalloEstudiantesDocente(e) }),
      });
  }

  protected excluido(e: EstudiantePersonal): boolean {
    return this.excluidos().some((id) => id.toLowerCase() === e.idEstudiante.toLowerCase());
  }

  protected elegido(e: EstudiantePersonal): boolean {
    return this.elegidos().has(e.idEstudiante);
  }

  protected alternar(e: EstudiantePersonal, marcar: boolean): void {
    if (this.excluido(e) || !accesoEstudianteHabilitado(e.estado)) return;
    const m = new Map(this.elegidos());
    if (marcar) m.set(e.idEstudiante, e);
    else m.delete(e.idEstudiante);
    this.elegidos.set(m);
    this.seleccion.emit([...m.values()]);
  }

  /** Vacía la selección (p. ej. tras convocar). */
  limpiarSeleccion(): void {
    this.elegidos.set(new Map());
    this.seleccion.emit([]);
  }

  private iniciar(): void {
    this.ocupado.set(true);
    this.aviso.set(null);
  }

  private terminar(aviso: Aviso): void {
    this.ocupado.set(false);
    this.aviso.set(aviso);
  }
}
