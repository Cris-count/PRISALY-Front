import { VISOR_QA_HABILITADO } from '../simulador/unreal/acceso-simulador';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, of, throwError } from 'rxjs';

import {
  SESION_VISUAL_UNREAL,
  validarSesionVisual,
} from '../simulador/unreal/configuracion-unreal';
import { ContenidoIntentoM5 } from '../simulador/models/contenido-intento.models';
import {
  ConvocatoriaEstudiante,
  FaseIntentoM5,
  FalloPortal,
  IntentoEstudiante,
  NarrativaIntentoM5,
  PortalEstudianteApi,
  ResultadoEstudiante,
} from './portal-estudiante.api';

type Vista = 'convocatorias' | 'exploracion' | 'intento' | 'finalizado' | 'resultado';
/** Estado REAL del simulador 3D (Unreal Pixel Streaming); nunca se simula una conexión. */
type EstadoSimulador =
  | 'configuracion-pendiente'
  | 'contexto-pendiente'
  | 'comprobando'
  | 'no-disponible'
  | 'senalizacion-disponible';
type Aviso = { tipo: 'error' | 'exito' | 'info'; texto: string } | null;

const CLAVE_INTENTOS = 'prisaly.portal.intentos';

const ESTADO_SESION: Readonly<Record<string, string>> = {
  SinIniciar: 'Programada',
  EnCurso: 'Abierta',
  Finalizado: 'Cerrada',
  Finalizada: 'Cerrada',
};

/**
 * DC-CIERRE-INTEGRAL-01-R2 (RF-22): una sesión `EnCurso` cuyo `finPrevisto` ya llegó sigue abierta administrativamente
 * (M4 la cierra el docente o DD-01), pero ya no admite primeros inicios: M5 los rechaza con 403 INICIO_NO_AUTORIZADO
 * mientras `ahora >= finPrevisto`. Un intento `EnCurso` existente sí se reanuda (IniciarIntentoServicio no comprueba
 * horario al reanudar). El reloj del navegador solo decide qué se muestra; la decisión la toma siempre el Backend.
 */
export function plazoVencido(c: ConvocatoriaEstudiante, ahora: number): boolean {
  if (c.estadoSesion !== 'EnCurso' || !c.finPrevisto) return false;
  const fin = Date.parse(c.finPrevisto);
  return !Number.isNaN(fin) && ahora >= fin;
}

/**
 * Mensaje claro para cada código tipado del servidor; el resto, mensaje genérico sin detalles técnicos.
 * `plazoVencido`: la acción se pidió sobre una convocatoria cuyo plazo ya terminó (RF-22).
 */
export function mensajePortal(e: unknown, plazoVencido = false): string {
  const f = e instanceof FalloPortal ? e : null;
  if (f?.estado === 401)
    return 'Tu sesión estudiantil terminó. Vuelve a ingresar con un nuevo código.';
  switch (f?.codigo) {
    case 'INICIO_NO_AUTORIZADO':
      // M5 no distingue el motivo (elegibilidad o plazo): solo se precisa cuando el plazo ya venció.
      return plazoVencido
        ? 'El plazo de esta sesión terminó: ya no se pueden iniciar intentos nuevos.'
        : 'No es posible iniciar el intento: la sesión no lo permite en este momento o tu convocatoria no está autorizada. Consulta con tu docente.';
    case 'REPETICION_NO_HABILITADA':
      return 'Ya realizaste esta actividad y tu docente no ha habilitado un nuevo intento.';
    case 'REVISION_OBSOLETA':
      return 'Tu respuesta cambió en otra ventana. Recargamos el intento para que continúes.';
    case 'INTENTO_NO_ENCONTRADO':
      return 'No encontramos ese intento entre los tuyos.';
    case 'TIEMPO_VENCIDO':
    case 'LIMITE_TEMPORAL_VENCIDO':
      return 'El tiempo máximo del intento terminó.';
    case 'INTENTO_FINALIZADO':
      return 'Este intento ya fue finalizado.';
    case 'CUESTIONARIO_NO_INICIADO':
      return 'Primero finaliza la investigación para poder responder el cuestionario.';
    case 'EXPLORACION_CERRADA':
      return 'La investigación de este intento ya terminó; continúa con el cuestionario.';
  }
  if (f?.estado === 403) return 'No tienes acceso a esta sesión.';
  if (f?.estado === 409) return 'La operación no es posible en el estado actual del intento.';
  return 'El servicio no está disponible en este momento. Inténtalo de nuevo.';
}

/** Intervención del guion lista para mostrar: quién habla, dónde y qué dice. */
export interface IntervencionVista {
  readonly id: string;
  readonly espacio: string;
  readonly personaje: string;
  readonly rol: string;
  readonly lineas: readonly { readonly quien: string; readonly texto: string }[];
}

/** Lectura del documento prisaly-guion-1 fijado en el intento (P1), sin interpretar consecuencias. */
export function intervencionesDelGuion(n: NarrativaIntentoM5): IntervencionVista[] {
  const d = n.definicion as unknown as {
    espacios?: { idEspacio: string; titulo?: string }[];
    personajes?: { idPersonaje: string; nombre?: string; rol?: string }[];
    intervenciones?: {
      idIntervencion: string;
      idEspacio?: string;
      idPersonaje?: string;
      dialogos?: { idPersonaje?: string; texto?: string }[];
    }[];
  };
  const espacio = new Map((d.espacios ?? []).map((e) => [e.idEspacio, e.titulo ?? e.idEspacio]));
  const persona = new Map((d.personajes ?? []).map((p) => [p.idPersonaje, p]));
  return (d.intervenciones ?? []).map((i) => ({
    id: i.idIntervencion,
    espacio: espacio.get(i.idEspacio ?? '') ?? i.idEspacio ?? '',
    personaje: persona.get(i.idPersonaje ?? '')?.nombre ?? i.idPersonaje ?? '',
    rol: persona.get(i.idPersonaje ?? '')?.rol ?? '',
    lineas: (i.dialogos ?? [])
      .filter((l) => typeof l.texto === 'string')
      .map((l) => ({ quien: persona.get(l.idPersonaje ?? '')?.nombre ?? l.idPersonaje ?? '', texto: l.texto! })),
  }));
}

/**
 * DC-DEMO-112 · Portal del estudiante (tras validar el código DD-02 B): sus convocatorias, el intento M5
 * (iniciar o reanudar, responder, finalizar) y el resultado publicado por el docente (N2).
 *
 * DC-DIA-INTEGRACION-03 (R2, DA-14): al abrir un intento se consulta primero su fase (P2). En `EXPLORACION` se muestra
 * el guion fijado en el intento (P1) y la acción «Finalizar investigación» (P3, con confirmación, sin retorno); las
 * preguntas solo se piden después. `SIN_FASES` (caso tradicional), `CUESTIONARIO` o un servidor sin fases (P2 404)
 * conservan el recorrido de siempre.
 */
@Component({
  selector: 'app-portal-estudiante',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './portal-estudiante.html',
  styleUrl: './portal-estudiante.css',
})
export class PortalEstudiante implements OnInit {
  protected readonly visorQaHabilitado = inject(VISOR_QA_HABILITADO);
  private readonly api = inject(PortalEstudianteApi);
  private readonly sesionVisual = inject(SESION_VISUAL_UNREAL);
  private sondeoVisual = 0;
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly vista = signal<Vista>('convocatorias');
  protected readonly cargando = signal(false);
  protected readonly aviso = signal<Aviso>(null);
  protected readonly convocatorias = signal<readonly ConvocatoriaEstudiante[] | null>(null);
  protected readonly sesionActual = signal<ConvocatoriaEstudiante | null>(null);
  protected readonly intento = signal<IntentoEstudiante | null>(null);
  protected readonly contenido = signal<ContenidoIntentoM5 | null>(null);
  protected readonly fase = signal<FaseIntentoM5['fase'] | null>(null);
  protected readonly narrativa = signal<NarrativaIntentoM5 | null>(null);
  protected readonly intervenciones = computed(() => {
    const n = this.narrativa();
    return n ? intervencionesDelGuion(n) : [];
  });
  /** Paso de confirmación de «Finalizar investigación»: la vuelta a la exploración no existe. */
  protected readonly confirmandoInvestigacion = signal(false);
  protected readonly guardando = signal<string | null>(null);
  protected readonly resultado = signal<ResultadoEstudiante | null>(null);
  protected readonly simulador = signal<EstadoSimulador>('comprobando');
  private readonly seleccion = signal<
    Readonly<Record<string, { opcion: string; revision: number }>>
  >({});

  protected readonly totalPreguntas = computed(
    () => this.contenido()?.caso.escenarios.reduce((n, e) => n + e.preguntas.length, 0) ?? 0,
  );
  protected readonly respondidas = computed(() => Object.keys(this.seleccion()).length);
  protected readonly progreso = computed(() =>
    this.totalPreguntas() === 0
      ? 0
      : Math.round((100 * this.respondidas()) / this.totalPreguntas()),
  );

  /** Reloj de presentación (RF-22): se refresca para que una tarjeta pase a «Plazo vencido» con el portal abierto. */
  protected readonly ahora = signal(Date.now());

  ngOnInit(): void {
    this.cargarConvocatorias();
    const reloj = setInterval(() => this.ahora.set(Date.now()), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(reloj));
  }

  protected vencida(c: ConvocatoriaEstudiante): boolean {
    return plazoVencido(c, this.ahora());
  }

  protected estadoSesion(c: ConvocatoriaEstudiante): string {
    if (this.vencida(c)) return 'Plazo vencido';
    return ESTADO_SESION[c.estadoSesion] ?? c.estadoSesion;
  }

  protected intentoGuardado(c: ConvocatoriaEstudiante): string | null {
    return this.leerIntentos()[c.idSesion] ?? null;
  }

  protected fecha(instante: string | null): string {
    if (!instante) return '—';
    const f = new Date(instante);
    return Number.isNaN(f.getTime())
      ? instante
      : f.toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
  }

  protected minutos(segundos: number): string {
    return segundos > 0 ? `${Math.round(segundos / 60)} min` : '—';
  }

  protected opcionElegida(idPregunta: string): string | null {
    return this.seleccion()[idPregunta]?.opcion ?? null;
  }

  protected cargarConvocatorias(): void {
    this.cargando.set(true);
    this.aviso.set(null);
    this.api
      .convocatorias()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.convocatorias.set(lista);
          this.cargando.set(false);
        },
        error: (e: unknown) => this.fallo(e),
      });
  }

  protected entrar(c: ConvocatoriaEstudiante): void {
    this.cargando.set(true);
    this.aviso.set(null);
    this.sesionActual.set(c);
    this.api
      .iniciarOReanudar(c.idSesion)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (intento) => this.abrirIntento(c, intento),
        error: (e: unknown) => this.fallo(e, plazoVencido(c, Date.now())),
      });
  }

  private abrirIntento(c: ConvocatoriaEstudiante, intento: IntentoEstudiante): void {
    this.guardarIntento(c.idSesion, intento.idIntento);
    this.intento.set(intento);
    this.seleccion.set(
      Object.fromEntries(
        intento.respuestas.map((r) => [
          r.idPregunta,
          { opcion: r.idOpcionSeleccionada, revision: r.revision },
        ]),
      ),
    );
    if (intento.estado === 'Finalizado') {
      this.cargando.set(false);
      this.vista.set('finalizado');
      return;
    }
    this.fase.set(null);
    this.narrativa.set(null);
    this.confirmandoInvestigacion.set(false);
    // P2 primero. Un 404 significa que el servidor no publica las fases (entorno tradicional): se sigue como siempre.
    this.api
      .fase(intento.idIntento)
      .pipe(
        catchError((e: unknown) =>
          e instanceof FalloPortal && e.estado === 404 ? of(null) : throwError(() => e),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (f) => {
          this.fase.set(f?.fase ?? null);
          if (f?.fase === 'EXPLORACION') this.abrirExploracion(intento.idIntento);
          else this.cargarContenido(intento.idIntento);
        },
        error: (e: unknown) => this.fallo(e),
      });
  }

  /** P1: el guion publicado que M5 fijó en este intento. */
  private abrirExploracion(idIntento: string): void {
    this.api
      .narrativa(idIntento)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (n) => {
          this.narrativa.set(n);
          this.cargando.set(false);
          this.vista.set('exploracion');
          this.comprobarSimulador();
        },
        error: (e: unknown) => {
          // La exploración se cerró en otra pestaña: se continúa con el cuestionario.
          if (e instanceof FalloPortal && e.codigo === 'EXPLORACION_CERRADA') this.cargarContenido(idIntento);
          else this.fallo(e);
        },
      });
  }

  protected pedirFinalizarInvestigacion(): void {
    this.aviso.set(null);
    this.confirmandoInvestigacion.set(true);
  }

  protected cancelarFinalizarInvestigacion(): void {
    this.confirmandoInvestigacion.set(false);
  }

  /** P3 (R2): transición oficial e idempotente a CUESTIONARIO; después se piden las preguntas. */
  protected finalizarInvestigacion(): void {
    const intento = this.intento();
    if (!intento || this.cargando()) return;
    this.cargando.set(true);
    this.aviso.set(null);
    this.api
      .iniciarCuestionario(intento.idIntento)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.confirmandoInvestigacion.set(false);
          this.fase.set('CUESTIONARIO');
          this.narrativa.set(null);
          this.cargarContenido(intento.idIntento);
        },
        error: (e: unknown) => {
          this.confirmandoInvestigacion.set(false);
          this.fallo(e);
        },
      });
  }

  private cargarContenido(idIntento: string): void {
    this.api
      .contenido(idIntento)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (contenido) => {
          this.contenido.set(contenido);
          this.cargando.set(false);
          this.vista.set('intento');
          this.comprobarSimulador();
        },
        error: (e: unknown) => this.fallo(e),
      });
  }

  protected elegir(idPregunta: string, idOpcion: string): void {
    const intento = this.intento();
    if (!intento || this.guardando()) return;
    const actual = this.seleccion()[idPregunta];
    if (actual?.opcion === idOpcion) return;
    this.guardando.set(idPregunta);
    this.aviso.set(null);
    this.api
      .responder(intento.idIntento, idPregunta, idOpcion, actual?.revision ?? 0)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.seleccion.update((s) => ({
            ...s,
            [idPregunta]: { opcion: r.idOpcionSeleccionada, revision: r.revision },
          }));
          this.guardando.set(null);
        },
        error: (e: unknown) => {
          this.guardando.set(null);
          this.aviso.set({ tipo: 'error', texto: mensajePortal(e) });
          if (e instanceof FalloPortal && e.codigo === 'REVISION_OBSOLETA') this.recargarIntento();
        },
      });
  }

  private recargarIntento(): void {
    const intento = this.intento();
    if (!intento) return;
    this.api.intento(intento.idIntento).subscribe({
      next: (i) =>
        this.seleccion.set(
          Object.fromEntries(
            i.respuestas.map((r) => [
              r.idPregunta,
              { opcion: r.idOpcionSeleccionada, revision: r.revision },
            ]),
          ),
        ),
    });
  }

  protected finalizar(): void {
    const intento = this.intento();
    if (!intento || this.cargando()) return;
    this.cargando.set(true);
    this.aviso.set(null);
    this.api
      .finalizar(intento.idIntento)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.cargando.set(false);
          this.vista.set('finalizado');
          this.aviso.set({
            tipo: 'exito',
            texto: 'Tu intento quedó registrado. Gracias por participar.',
          });
        },
        error: (e: unknown) => this.fallo(e),
      });
  }

  protected verResultado(idIntento?: string | null): void {
    const id = idIntento ?? this.intento()?.idIntento;
    if (!id) return;
    this.cargando.set(true);
    this.aviso.set(null);
    this.api
      .resultado(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.cargando.set(false);
          this.resultado.set(r);
          if (r) {
            this.vista.set('resultado');
          } else {
            this.aviso.set({
              tipo: 'info',
              texto:
                'Tu docente todavía no ha publicado la calificación. Vuelve a consultar más tarde.',
            });
          }
        },
        error: (e: unknown) => this.fallo(e),
      });
  }

  protected volver(): void {
    this.vista.set('convocatorias');
    this.intento.set(null);
    this.contenido.set(null);
    this.fase.set(null);
    this.narrativa.set(null);
    this.confirmandoInvestigacion.set(false);
    this.resultado.set(null);
    this.aviso.set(null);
    this.cargarConvocatorias();
  }

  protected salir(): void {
    this.api.cerrarSesion().subscribe(() => {
      sessionStorage.removeItem(CLAVE_INTENTOS);
      void this.router.navigate(['/acceso']);
    });
  }

  /**
   * Punto de entrada al simulador 3D desde el intento activo. Comprueba de verdad la señalización de Pixel
   * Streaming de la asignación visual explícita. La vista 3D solo se abre en el entorno autorizado
   * (`simuladorUnrealLocal` y ruta de demostración); en otro caso se informa el estado real y el recorrido
   * académico sigue en esta pantalla.
   */
  protected comprobarSimulador(): void {
    const sondeo = ++this.sondeoVisual;
    const visual = this.sesionVisual;
    if (!visual) {
      this.simulador.set('configuracion-pendiente');
      return;
    }
    if (!this.intento() || (!this.contenido() && !this.narrativa())) {
      this.simulador.set('contexto-pendiente');
      return;
    }
    try {
      validarSesionVisual(visual);
    } catch {
      this.simulador.set('configuracion-pendiente');
      return;
    }
    this.simulador.set('comprobando');
    let ws: WebSocket | null = null;
    let finalizado = false;
    const fin = (estado: EstadoSimulador) => {
      if (finalizado) return;
      finalizado = true;
      clearTimeout(limite);
      try {
        ws?.close();
      } catch {}
      if (sondeo === this.sondeoVisual) this.simulador.set(estado);
    };
    const limite = setTimeout(() => fin('no-disponible'), 2500);
    this.destroyRef.onDestroy(() => {
      clearTimeout(limite);
      finalizado = true;
      try {
        ws?.close();
      } catch {}
    });
    try {
      ws = new WebSocket(visual.urlSenalizacion);
      // Un handshake no demuestra que exista un streamer o intercambio académico.
      ws.onopen = () => fin('senalizacion-disponible');
      ws.onerror = () => fin('no-disponible');
      ws.onclose = () => fin('no-disponible');
    } catch {
      fin('no-disponible');
    }
  }

  protected abrirSimulador(): void {
    const i = this.intento(),
      c = this.contenido(),
      s = this.sesionActual();
    if (this.visorQaHabilitado && i && c && c.idIntento === i.idIntento) {
      void this.router.navigate(['/simulador-unreal'], {
        state: {
          idIntento: i.idIntento,
          idSesion: c.idSesion,
          idCaso: c.caso.idCaso,
          tituloCaso: c.caso.titulo,
        },
      });
      return;
    }
    // En EXPLORACION todavía no hay contenido académico: el visor recibe el contexto de la convocatoria y la guarda de
    // la ruta vuelve a comprobar la titularidad con P1 (M5).
    if (this.visorQaHabilitado && i && s && this.narrativa()?.idIntento === i.idIntento) {
      void this.router.navigate(['/simulador-unreal'], {
        state: { idIntento: i.idIntento, idSesion: s.idSesion, idCaso: s.idCaso, tituloCaso: 'Caso situacional' },
      });
      return;
    }
    this.aviso.set({
      tipo: 'info',
      texto: 'El simulador no está disponible. Puedes continuar esta actividad en el portal.',
    });
  }

  private fallo(e: unknown, vencido = false): void {
    this.cargando.set(false);
    // FE-UX-03 (obs. 2 de DC-OPS-81): sin sesión estudiantil (401) no se deja la estructura vacía; se vuelve
    // al acceso por código con un aviso. Es independiente de la sesión de personal.
    if (e instanceof FalloPortal && e.estado === 401) {
      void this.router.navigate(['/estudiante/acceso'], { queryParams: { aviso: 'sesion-estudiante' }, replaceUrl: true });
      return;
    }
    this.aviso.set({ tipo: 'error', texto: mensajePortal(e, vencido) });
  }

  private leerIntentos(): Record<string, string> {
    try {
      return JSON.parse(sessionStorage.getItem(CLAVE_INTENTOS) ?? '{}') as Record<string, string>;
    } catch {
      return {};
    }
  }

  private guardarIntento(idSesion: string, idIntento: string): void {
    sessionStorage.setItem(
      CLAVE_INTENTOS,
      JSON.stringify({ ...this.leerIntentos(), [idSesion]: idIntento }),
    );
  }
}
