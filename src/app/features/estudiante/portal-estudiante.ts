import { inicialesNombre } from '../academico/panel-administracion-m1';
import { ContextoAcademicoUnreal, VISOR_QA_HABILITADO } from '../simulador/unreal/acceso-simulador';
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
import { RelojIntento } from './reloj-intento';
import { TemporizadorIntento } from './temporizador-intento';
import {
  ConvocatoriaEstudiante,
  FaseIntentoM5,
  FalloPortal,
  IntentoEstudiante,
  IntentoPropio,
  IntentosPropios,
  NarrativaIntentoM5,
  PerfilEstudiante,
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

/** Registro local anterior a C2a: ya no se escribe; solo se borra al cerrar sesión por si quedó de una versión previa. */
const CLAVE_INTENTOS_LEGADO = 'prisaly.portal.intentos';

/** DC-CIERRE-F1-01 (D02) · estado principal del intento vigente de una convocatoria, según C2a y el reloj del servidor. */
export type EstadoPrincipalIntento = 'EnCurso' | 'TiempoAgotado' | 'Finalizada';

/** Resumen de los intentos propios de una convocatoria (C2a). No decide cuál es el académicamente válido. */
export interface IntentosConvocatoria {
  /** El de mayor `numeroIntento`: el que se reanuda o el último registrado. */
  readonly vigente: IntentoPropio;
  readonly estado: EstadoPrincipalIntento;
  /** Bandera de repetición: existe más de un intento en la convocatoria. */
  readonly repeticion: boolean;
  readonly total: number;
}

/** `ahoraServidorEstimado`: reloj del servidor (`ahoraServidor` de C2a más el tiempo transcurrido en el navegador). */
export function intentosPorConvocatoria(
  propios: IntentosPropios | null,
  ahoraServidorEstimado: number,
): Readonly<Record<string, IntentosConvocatoria>> {
  const grupos: Record<string, IntentoPropio[]> = {};
  for (const i of propios?.intentos ?? []) (grupos[i.idConvocatoria] ??= []).push(i);
  return Object.fromEntries(
    Object.entries(grupos).map(([id, lista]) => {
      const vigente = lista.reduce((a, b) => (b.numeroIntento > a.numeroIntento ? b : a));
      const limite = Date.parse(vigente.limiteTemporal);
      const estado: EstadoPrincipalIntento =
        vigente.estado === 'Finalizado'
          ? 'Finalizada'
          : !Number.isNaN(limite) && ahoraServidorEstimado >= limite
            ? 'TiempoAgotado'
            : 'EnCurso';
      return [id, { vigente, estado, repeticion: lista.length > 1, total: lista.length }];
    }),
  );
}

/** DC-SIM-UX-03-R1 (OBS-02.5): filtros del panel, derivados solo del estado administrativo de cada sesión. */
export type FiltroConvocatorias = 'todas' | 'abiertas' | 'proximas' | 'cerradas';

/** Grupo de una convocatoria según los datos que M4 entrega al estudiante (sin estado de intento: no lo publica). */
export function grupoConvocatoria(
  c: ConvocatoriaEstudiante,
  ahora: number,
): Exclude<FiltroConvocatorias, 'todas'> {
  if (c.estadoSesion === 'SinIniciar') return 'proximas';
  if (c.estadoSesion === 'EnCurso' && !plazoVencido(c, ahora)) return 'abiertas';
  return 'cerradas';
}

const ESTADO_SESION: Readonly<Record<string, string>> = {
  SinIniciar: 'Programada',
  EnCurso: 'Disponible',
  Finalizado: 'Cerrada',
  Finalizada: 'Cerrada',
};

const ESTADO_INTENTO: Readonly<Record<string, string>> = {
  EnCurso: 'En curso',
  TiempoAgotado: 'Tiempo agotado',
  Finalizada: 'Finalizada',
};

/** Estado visible de una convocatoria: el del intento propio si existe; si no, el de la sesión. */
export function estadoTarjeta(
  c: ConvocatoriaEstudiante,
  intentos: IntentosConvocatoria | null,
  vencida: boolean,
): string {
  if (c.estadoSesion === 'SinIniciar') return 'Programada';
  if (intentos && ESTADO_INTENTO[intentos.estado]) return ESTADO_INTENTO[intentos.estado];
  if (vencida) return 'Cerrada';
  return ESTADO_SESION[c.estadoSesion] ?? c.estadoSesion;
}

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

export { mensajePortal } from './mensajes-portal';
import { mensajePortal } from './mensajes-portal';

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
      .map((l) => ({
        quien: persona.get(l.idPersonaje ?? '')?.nombre ?? l.idPersonaje ?? '',
        texto: l.texto!,
      })),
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
  imports: [TemporizadorIntento],
  templateUrl: './portal-estudiante.html',
  styleUrls: [
    './portal-estudiante.css',
    './portal-estudiante-tarjetas.css',
    './portal-estudiante-actividad.css',
  ],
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
  /** OBS-03.2: reloj compartido con el simulador; se ancla con cada respuesta del servidor. */
  protected readonly reloj = inject(RelojIntento);
  /** OBS-01.3: el límite del intento pasó en exploración; M5 rechazará la entrada al cuestionario (D-SIM-3). */
  protected readonly vencidoEnExploracion = computed(
    () =>
      this.fase() === 'EXPLORACION' &&
      this.reloj.vencido() &&
      this.reloj.intento() === this.intento()?.idIntento,
  );
  protected readonly filtro = signal<FiltroConvocatorias>('todas');
  protected readonly filtros: readonly {
    readonly id: FiltroConvocatorias;
    readonly texto: string;
  }[] = [
    { id: 'todas', texto: 'Todas' },
    { id: 'abiertas', texto: 'Abiertas' },
    { id: 'proximas', texto: 'Próximas' },
    { id: 'cerradas', texto: 'Cerradas' },
  ];
  /** OBS-02.5: cifras de las convocatorias devueltas por M4 (lista completa, sin paginar). */
  protected readonly resumen = computed(() => {
    const lista = this.convocatorias() ?? [];
    const ahora = this.ahora();
    const cuenta = (g: FiltroConvocatorias) =>
      lista.filter((c) => grupoConvocatoria(c, ahora) === g).length;
    return {
      todas: lista.length,
      abiertas: cuenta('abiertas'),
      proximas: cuenta('proximas'),
      cerradas: cuenta('cerradas'),
    };
  });
  protected readonly visibles = computed(() => {
    const f = this.filtro();
    const ahora = this.ahora();
    return (this.convocatorias() ?? []).filter(
      (c) => f === 'todas' || grupoConvocatoria(c, ahora) === f,
    );
  });
  /** C3: nombre y correo de la cuenta de la sesión (M1). Se vacía al cerrar sesión. */
  protected readonly perfil = signal<PerfilEstudiante | null>(null);
  /** V7: iniciales del nombre real para el avatar (misma regla que el directorio administrativo). */
  protected readonly iniciales = inicialesNombre;
  /**
   * C2a: intentos propios según M5 (recuperables desde cualquier navegador). Sustituye al registro en `sessionStorage`.
   * `null` mientras no se haya podido consultar: entonces no se afirma ningún estado de intento.
   */
  protected readonly intentosPropios = signal<IntentosPropios | null>(null);
  /** Diferencia servidor − navegador al recibir C2a: «Tiempo agotado» se decide con el reloj del servidor. */
  private desfaseServidor = 0;
  protected readonly porConvocatoria = computed(() =>
    intentosPorConvocatoria(this.intentosPropios(), this.ahora() + this.desfaseServidor),
  );
  /** Estado del resultado (calificación existente) del intento vigente finalizado; 404 → «Resultado pendiente». */
  protected readonly resultados = signal<Readonly<Record<string, 'publicado' | 'pendiente'>>>({});
  /** C1: título real del caso por intento (expediente). Sin título disponible se conserva el texto genérico. */
  protected readonly titulos = signal<Readonly<Record<string, string>>>({});
  protected readonly tituloActual = computed(() => {
    const id = this.intento()?.idIntento;
    return id ? (this.titulos()[id] ?? null) : null;
  });
  /** Tras finalizar la investigación desde el simulador (OBS-04.7) se reanuda ese intento: no se crea otro. */
  private reanudarSesion: string | null = null;

  ngOnInit(): void {
    const estado = (history.state ?? {}) as { reanudarSesion?: unknown };
    this.reanudarSesion = typeof estado.reanudarSesion === 'string' ? estado.reanudarSesion : null;
    this.cargarPerfil();
    this.cargarConvocatorias();
    const reloj = setInterval(() => this.ahora.set(Date.now()), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(reloj));
  }

  protected vencida(c: ConvocatoriaEstudiante): boolean {
    return plazoVencido(c, this.ahora());
  }

  /**
   * DC-CIERRE-FUNCIONAL-04: estado de la tarjeta (Programada, Disponible, En curso, Tiempo agotado, Finalizada,
   * Cerrada) a partir de lo que informan M4 (sesión) y C2a (intentos propios). Solo presenta; el Backend decide.
   */
  protected estadoSesion(c: ConvocatoriaEstudiante): string {
    return estadoTarjeta(c, this.intentosDe(c), this.vencida(c));
  }

  protected intentosDe(c: ConvocatoriaEstudiante): IntentosConvocatoria | null {
    return this.porConvocatoria()[c.idConvocatoria] ?? null;
  }

  protected tituloDe(c: ConvocatoriaEstudiante): string | null {
    const vigente = this.intentosDe(c)?.vigente;
    return vigente ? (this.titulos()[vigente.idIntento] ?? null) : null;
  }

  /** C3: la cabecera solo muestra lo que M1 confirma; un fallo deja el texto genérico y no bloquea el portal. */
  private cargarPerfil(): void {
    this.api
      .perfil()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (p) => this.perfil.set(p), error: () => this.perfil.set(null) });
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
          this.cargarIntentosPropios();
          const pendiente =
            this.reanudarSesion && lista.find((c) => c.idSesion === this.reanudarSesion);
          this.reanudarSesion = null;
          if (pendiente) this.entrar(pendiente);
        },
        error: (e: unknown) => this.fallo(e),
      });
  }

  /**
   * C2a: estado de los intentos desde el servidor. Para el intento vigente de cada convocatoria se pide además el título
   * (C1) y, si está finalizado, el estado del resultado con el GET de calificación existente. Un fallo no inventa estados.
   */
  private cargarIntentosPropios(): void {
    this.api
      .intentosPropios()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          const servidor = Date.parse(r.ahoraServidor);
          this.desfaseServidor = Number.isNaN(servidor) ? 0 : servidor - Date.now();
          this.intentosPropios.set(r);
          for (const g of Object.values(this.porConvocatoria())) {
            this.cargarTitulo(g.vigente.idIntento);
            if (g.vigente.estado === 'Finalizado') this.cargarEstadoResultado(g.vigente.idIntento);
          }
        },
        error: (e: unknown) => {
          this.intentosPropios.set(null);
          if (e instanceof FalloPortal && e.estado === 401) this.fallo(e);
        },
      });
  }

  private cargarTitulo(idIntento: string): void {
    if (this.titulos()[idIntento]) return;
    this.api
      .expediente(idIntento)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (e) => this.titulos.update((m) => ({ ...m, [idIntento]: e.titulo })),
        error: () => undefined, // sin título publicable se mantiene el texto genérico
      });
  }

  private cargarEstadoResultado(idIntento: string): void {
    this.api
      .resultado(idIntento)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) =>
          this.resultados.update((m) => ({ ...m, [idIntento]: r ? 'publicado' : 'pendiente' })),
        error: () => undefined,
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
    this.intento.set(intento);
    this.cargarTitulo(intento.idIntento);
    if (intento.estado === 'EnCurso')
      this.reloj.registrar(
        intento.idIntento,
        intento.limiteTemporal,
        intento.ahoraServidor,
        intento.inicio,
      );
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
          if (f && f.estadoIntento === 'EnCurso')
            this.reloj.registrar(
              f.idIntento,
              f.limiteTemporal,
              f.ahoraServidor,
              intento.inicio ?? f.fechaInicioExploracion,
            );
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
          if (e instanceof FalloPortal && e.codigo === 'EXPLORACION_CERRADA')
            this.cargarContenido(idIntento);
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

  /** DC-SIM-UX-03-R2: «Finalizar intento» es irreversible; se confirma y se avisa si quedan preguntas sin responder. */
  protected readonly confirmandoFinalizar = signal(false);
  protected readonly sinResponder = computed(() =>
    Math.max(0, this.totalPreguntas() - this.respondidas()),
  );

  protected pedirFinalizarIntento(): void {
    this.aviso.set(null);
    this.confirmandoFinalizar.set(true);
  }

  protected finalizar(): void {
    const intento = this.intento();
    if (!intento || this.cargando()) return;
    this.confirmandoFinalizar.set(false);
    this.cargando.set(true);
    this.aviso.set(null);
    this.api
      .finalizar(intento.idIntento)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.cargando.set(false);
          this.reloj.limpiar(); // intento finalizado: ya no corre tiempo para él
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
    this.reloj.limpiar();
    this.confirmandoFinalizar.set(false);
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

  private readonly contextoVisor = inject(ContextoAcademicoUnreal);
  protected readonly cerrandoSesion = signal(false);

  /**
   * OBS-02.2: cierre real (M1 `POST /v1/acceso-estudiante/cerrar-sesion` revoca la sesión y borra la cookie HttpOnly en
   * el servidor). Solo entonces se limpia el estado local de este portal (intentos recordados, reloj y contexto del
   * visor) y se vuelve al acceso. Si el servidor no confirma, no se aparenta el cierre. Un 401 significa que la sesión
   * ya no existía: también se limpia.
   */
  protected salir(): void {
    if (this.cerrandoSesion()) return;
    this.cerrandoSesion.set(true);
    const limpiar = () => {
      sessionStorage.removeItem(CLAVE_INTENTOS_LEGADO);
      this.reloj.limpiar();
      this.perfil.set(null);
      this.intentosPropios.set(null);
      this.titulos.set({});
      this.resultados.set({});
      this.contextoVisor.actual.set(null);
      this.contextoVisor.aplicado = null;
      this.convocatorias.set(null);
      this.intento.set(null);
      this.contenido.set(null);
      this.narrativa.set(null);
      this.resultado.set(null);
      void this.router.navigate(['/acceso']);
    };
    this.api.cerrarSesion().subscribe({
      next: limpiar,
      error: (e: unknown) => {
        this.cerrandoSesion.set(false);
        if (e instanceof FalloPortal && e.estado === 401) return limpiar();
        this.aviso.set({
          tipo: 'error',
          texto: 'No se pudo cerrar la sesión en el servidor. Inténtalo de nuevo.',
        });
      },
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
        state: {
          idIntento: i.idIntento,
          idSesion: s.idSesion,
          idCaso: s.idCaso,
          // C1: sin título aquí, la guarda del visor lo pide al expediente.
          tituloCaso: this.tituloActual(),
        },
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
      void this.router.navigate(['/estudiante/acceso'], {
        queryParams: { aviso: 'sesion-estudiante' },
        replaceUrl: true,
      });
      return;
    }
    this.aviso.set({ tipo: 'error', texto: mensajePortal(e, vencido) });
  }
}
