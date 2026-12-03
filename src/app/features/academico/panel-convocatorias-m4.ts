import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, concatMap, from, map, of, toArray } from 'rxjs';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { aFalloAcademico } from './academico-http';
import { CasosSesionStore } from './casos-sesion.store';
import { RouterLink } from '@angular/router';
import { PARAM_SESION, ParametroRecorrido, SELECCION_INVALIDADA } from './contexto-recorrido';
import { EstudiantePersonal } from './estudiantes-personal.api';
import { PanelEstudiantesDocente } from './panel-estudiantes-docente';
import { convocatoriaVigente, ETIQUETA_ESTADO, MENSAJES_M4, partesM4 } from './panel-sesiones-m4';
import { admiteCambios, Convocatoria, SesionAcademica, SesionesM4Api } from './sesiones-m4.api';

/** `detalle`: dato técnico secundario (HTTP y código); nunca es el mensaje principal. */
type Aviso = { tipo: 'exito' | 'error' | 'info'; texto: string; detalle?: string } | null;

/** DC-CIERRE-FUNCIONAL-04: resultado de la convocatoria de un estudiante, tal como lo decidió M4. */
export interface ResultadoConvocatoria {
  readonly nombre: string;
  readonly correo: string;
  readonly ok: boolean;
  readonly texto: string;
}

/**
 * FE-53-E · DC-CIERRE-DOCENTE-01. Convocatorias de una sesión (M4). Los estudiantes se eligen por
 * nombre o correo (`GET /v1/personal/estudiantes`); el identificador se maneja internamente. M4 recibe
 * una convocatoria por estudiante y decide las reglas (sesión sin iniciar, duplicados).
 */
@Component({
  selector: 'app-panel-convocatorias-m4',
  imports: [PanelEstudiantesDocente, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './panel-convocatorias-m4.html',
  styleUrls: [
    './panel-academico.css',
    './panel-academico-tablas.css',
    './panel-academico-sesiones.css',
  ],
})
export class PanelConvocatoriasM4 {
  private readonly api = inject(SesionesM4Api);
  private readonly sesion = inject(SesionPersonalM1);
  private readonly destroyRef = inject(DestroyRef);
  private readonly casos = inject(CasosSesionStore);

  protected readonly etiqueta = ETIQUETA_ESTADO;
  protected readonly admiteCambios = admiteCambios;
  protected readonly sesionValida = computed(() => this.sesion.estado().tipo === 'valida');
  protected readonly sesiones = signal<readonly SesionAcademica[] | null>(null);
  protected readonly seleccionada = signal<SesionAcademica | null>(null);
  protected readonly convocatorias = signal<readonly Convocatoria[] | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly aviso = signal<Aviso>(null);
  /** DC-CIERRE-FUNCIONAL-04: el dashboard carga las sesiones al verificar la sesión (también tras recargar). */
  readonly cargarAlIniciar = input(false);
  /** Paso de revisión antes de confirmar la convocatoria. */
  protected readonly revisando = signal(false);
  protected readonly resultados = signal<readonly ResultadoConvocatoria[]>([]);
  protected readonly abiertas = computed(() => (this.sesiones() ?? []).filter((s) => admiteCambios(s.estado)));
  protected readonly cerradas = computed(() => (this.sesiones() ?? []).filter((s) => !admiteCambios(s.estado)));
  protected readonly vigentes = computed(() => (this.convocatorias() ?? []).filter(convocatoriaVigente).length);
  /** FE-55: sesión activa compartida por URL con el panel de sesiones. */
  private readonly paramSesion = new ParametroRecorrido(PARAM_SESION);
  private sesionPendiente: string | null = null;

  constructor() {
    effect(() => {
      if (this.sesionValida() && this.cargarAlIniciar())
        untracked(() => {
          if (this.sesiones() === null && !this.ocupado()) this.cargarSesiones();
        });
    });
    this.paramSesion
      .invalidaciones()
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.ocupado()) this.sesionPendiente = SELECCION_INVALIDADA;
        else this.sesionPendiente = null;
        this.seleccionada.set(null);
        this.convocatorias.set(null);
      });

    // La sesión de la URL se vuelve a consultar en M4 antes de mostrar sus convocatorias.
    this.paramSesion
      .cambios()
      .pipe(takeUntilDestroyed())
      .subscribe((id) => {
        if (this.ocupado()) {
          this.sesionPendiente = id;
          if (this.seleccionada()?.id.toLowerCase() !== id) {
            this.seleccionada.set(null);
            this.convocatorias.set(null);
          }
        } else if (this.seleccionada()?.id.toLowerCase() !== id) this.consultarSesion(id);
      });
  }

  /** Estudiantes elegidos en el selector para convocar. */
  protected readonly elegidos = signal<readonly EstudiantePersonal[]>([]);
  protected readonly idsConvocados = computed(() =>
    (this.convocatorias() ?? []).map((c) => c.estudianteId),
  );
  private readonly selector = viewChild(PanelEstudiantesDocente);

  protected alElegir(lista: readonly EstudiantePersonal[]): void {
    this.elegidos.set(lista);
    if (lista.length === 0) this.revisando.set(false);
  }

  /** Muestra la selección para revisarla antes de enviarla a M4. */
  protected revisar(): void {
    if (this.elegidos().length > 0) this.revisando.set(true);
  }

  protected volverASeleccion(): void {
    this.revisando.set(false);
  }

  /** DC-CIERRE-DOCENTE-02: nombre y correo que devuelve M4 al titular; nunca el identificador. */
  protected estudiante(c: Convocatoria): string {
    if (c.estudianteNombre && c.estudianteCorreo) return `${c.estudianteNombre} · ${c.estudianteCorreo}`;
    return c.estudianteNombre ?? c.estudianteCorreo ?? 'Estudiante sin datos disponibles';
  }

  /** Título del caso de la sesión si es uno de los casos propios recordados; nunca el identificador. */
  protected tituloCaso(idCaso: string): string {
    const id = idCaso.toLowerCase();
    return this.casos.casos().find((c) => c.idCaso.toLowerCase() === id)?.titulo ?? 'publicado';
  }

  protected cargarSesiones(): void {
    this.iniciar();
    this.api
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.sesiones.set(lista);
          this.terminar(null);
        },
        error: (e: unknown) => this.fallar(e),
      });
  }

  private consultarSesion(id: string): void {
    if (this.seleccionada()?.id.toLowerCase() !== id.toLowerCase()) {
      this.seleccionada.set(null);
      this.convocatorias.set(null);
    }
    this.iniciar();
    this.api
      .consultar(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (s) => this.seleccionar(s),
        error: (e: unknown) => {
          this.seleccionada.set(null);
          this.convocatorias.set(null);
          this.fallar(e);
        },
      });
  }

  protected seleccionar(s: SesionAcademica, avisoFinal: Aviso = null): void {
    if (this.sesionPendiente && this.sesionPendiente !== s.id.toLowerCase()) {
      this.terminar(null);
      return;
    }
    if (this.seleccionada()?.id !== s.id) {
      this.resultados.set([]);
      this.revisando.set(false);
    }
    this.seleccionada.set(s);
    this.paramSesion.fijar(s.id);
    this.iniciar();
    this.api
      .convocatorias(s.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          if (!this.sesionPendiente || this.sesionPendiente === s.id.toLowerCase()) {
            this.convocatorias.set(lista);
          }
          this.terminar(avisoFinal);
        },
        error: (e: unknown) => {
          this.convocatorias.set(null);
          this.fallar(e);
        },
      });
  }

  /** Una convocatoria M4 por estudiante, en orden; el resultado se resume por nombre. */
  protected convocar(): void {
    const s = this.seleccionada();
    const lista = this.elegidos();
    if (!s || lista.length === 0 || this.ocupado() || !admiteCambios(s.estado)) return;
    this.iniciar();
    from(lista)
      .pipe(
        concatMap((e) =>
          this.api.convocar(s.id, e.idEstudiante).pipe(
            map(() => ({ e, ok: true as const, error: null as unknown })),
            catchError((error: unknown) => of({ e, ok: false as const, error })),
          ),
        ),
        toArray(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((resultados) => {
        const ok = resultados.filter((r) => r.ok).map((r) => r.e.nombre);
        const ko = resultados
          .filter((r) => !r.ok)
          .map((r) => `${r.e.nombre}: ${this.textoFallo(r.error)}`);
        // DC-CIERRE-FUNCIONAL-04: resultado por estudiante. Un correo que falla no deshace la convocatoria:
        // M7 la registra en la misma transacción como envío pendiente (bandeja de salida).
        this.resultados.set(
          resultados.map((r) => ({
            nombre: r.e.nombre,
            correo: r.e.correo,
            ok: r.ok,
            texto: r.ok ? 'Convocado; notificación por correo registrada.' : this.textoFallo(r.error),
          })),
        );
        this.revisando.set(false);
        this.selector()?.limpiarSeleccion();
        const partes = [
          ok.length ? `Convocados y verificados en el servidor: ${ok.join(', ')}.` : '',
          ko.length ? `No convocados: ${ko.join(' · ')}` : '',
        ].filter(Boolean);
        // Persistencia: se vuelve a consultar el listado del servidor.
        this.seleccionar(s, { tipo: ko.length ? 'error' : 'exito', texto: partes.join(' ') });
      });
  }

  private textoFallo(e: unknown): string {
    const fallo = aFalloAcademico(e);
    return fallo.estado === 409 && !(fallo.codigo && MENSAJES_M4[fallo.codigo])
      ? 'ya estaba convocado o la sesión no admite cambios.'
      : partesM4(e, 'el servidor rechazó la convocatoria por una regla académica.').texto;
  }

  protected fecha(instante: string | null): string {
    if (!instante) return '—';
    const f = new Date(instante);
    return Number.isNaN(f.getTime()) ? instante : f.toLocaleString();
  }

  private iniciar(): void {
    this.ocupado.set(true);
    this.aviso.set(null);
  }

  private terminar(aviso: Aviso): void {
    this.ocupado.set(false);
    const pendiente = this.sesionPendiente;
    this.sesionPendiente = null;
    if (pendiente === SELECCION_INVALIDADA) return;
    if (pendiente && this.seleccionada()?.id.toLowerCase() !== pendiente) {
      this.consultarSesion(pendiente);
      return;
    }
    this.aviso.set(aviso);
  }

  private fallar(e: unknown): void {
    const fallo = aFalloAcademico(e);
    const partes = partesM4(
      e,
      'El servidor rechazó la convocatoria por una regla académica (por ejemplo, estudiante ya convocado o sesión iniciada).',
    );
    const texto =
      fallo.estado === 404 && !(fallo.codigo && MENSAJES_M4[fallo.codigo])
        ? 'La sesión o el estudiante no existen.'
        : partes.texto;
    this.terminar({ tipo: 'error', texto, detalle: partes.detalle });
  }
}
