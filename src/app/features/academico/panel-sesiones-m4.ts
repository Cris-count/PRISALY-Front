import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { RouterLink } from '@angular/router';
import { aFalloAcademico, detalleTecnico, mensajeFallo, UUID_RE } from './academico-http';
import { CAPACIDADES_DC99 } from './capacidades-dc99';
import {
  ETIQUETA_EVALUACION,
  ETIQUETA_PARTICIPACION,
  etiqueta as etiquetaCatalogo,
  FilaParticipacion,
  ParticipacionesDc92Api,
} from './participaciones-dc92.api';
import { CasosSesionStore } from './casos-sesion.store';
import { CasoDocente, CasosM3Api, Versionado } from './casos-m3.api';
import { catchError, EMPTY, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { PanelRecuperacionValores } from './panel-recuperacion-valores';
import { PanelParticipacionesDc92 } from './panel-participaciones-dc92';
import {
  PARAM_CASO,
  PARAM_SESION,
  ParametroRecorrido,
  SELECCION_INVALIDADA,
  uuidDeParametro,
} from './contexto-recorrido';
import {
  admiteCambios,
  Convocatoria,
  EstadoSesion,
  SesionAcademica,
  SesionesM4Api,
  SIGUIENTE_ESTADO,
} from './sesiones-m4.api';

/** `detalle`: dato técnico secundario (HTTP y código); nunca es el mensaje principal. */
type Aviso = { tipo: 'exito' | 'error' | 'info'; texto: string; detalle?: string } | null;

/** DC-CIERRE-FUNCIONAL-04: espacios del módulo de sesiones. */
export type VistaSesiones = 'mis-sesiones' | 'programar' | 'detalle';

/** Estudiante convocado: datos de M4 (convocatoria) y, si DD-09 está habilitada, su seguimiento. */
export interface ConvocadoSesion {
  readonly convocatoria: Convocatoria;
  readonly participacion: FilaParticipacion | null;
}

/**
 * FE-55. Códigos publicados por `M4ExceptionHandler` (Backend 773818c). Solo traducen el motivo
 * que ya decidió el servidor; ningún código se infiere en Angular.
 */
export const MENSAJES_M4: Readonly<Record<string, string>> = {
  'M4-NO-AUTENTICADO': 'La sesión no es válida o expiró. Inicia sesión de nuevo.',
  'M4-SIN-PERMISO': 'El servidor denegó la operación: la identidad no tiene el permiso requerido.',
  'M4-SESION-AJENA': 'La sesión pertenece a otro docente.',
  'M4-SESION-NO-ENCONTRADA': 'La sesión no existe o no es accesible.',
  'M4-CASO-NO-PUBLICADO':
    'El caso no existe o no está publicado: solo se programan casos publicados.',
  'M4-SESION-DUPLICADA': 'Ya existe una sesión con el mismo caso, docente y rango de fechas.',
  'M4-ESTADO-INVALIDO': 'La transición de estado no está permitida para la sesión.',
  // FE-57: `SesionOperacionNoPermitidaException` (409), observado en QA real al pedir una
  // transición que el estado actual no admite (por ejemplo, si otra pestaña ya la cambió).
  'M4-OPERACION-NO-PERMITIDA':
    'La sesión no admite esa operación en su estado actual. Vuelve a consultarla.',
  'M4-CONVOCATORIA-DUPLICADA': 'El estudiante ya está convocado a esta sesión.',
  'M4-CONVOCATORIA-NO-PERMITIDA': 'La sesión ya no admite convocatorias en su estado actual.',
  'M4-SESION-CON-CONVOCATORIAS': 'La sesión ya tiene convocatorias y no admite ese cambio.',
  'M4-SESION-CON-PARTICIPACIONES': 'La sesión ya tiene participaciones y no admite ese cambio.',
  'M4-FECHA-INVALIDA': 'La fecha de fin debe ser posterior a la de inicio.',
  'M4-DURACION-INVALIDA': 'La duración máxima de participación debe ser positiva.',
  'M4-VALIDACION': 'Los datos no cumplen las validaciones del servidor.',
  'M4-REFERENCIA-NO-VALIDA': 'Algún identificador enviado no es válido o no existe.',
  'M4-BLOQUEO-ACADEMICO-NO-CONFIRMADO':
    'El servidor no pudo confirmar el bloqueo académico del caso; la sesión no se programó.',
  'M4-PROVEEDOR-NO-DISPONIBLE': 'Un servicio requerido por M4 no está disponible.',
};

/** Texto de error de M4: mensaje del código publicado o, si no hay código, el genérico. */
export function mensajeM4(e: unknown, generico409: string): string {
  const fallo = aFalloAcademico(e);
  const texto =
    (fallo.codigo && MENSAJES_M4[fallo.codigo]) ||
    (fallo.estado === 409 ? generico409 : mensajeFallo(fallo));
  return `${texto}${fallo.estado > 0 ? ` (HTTP ${fallo.estado}${fallo.codigo ? ` · ${fallo.codigo}` : ''})` : ''}`;
}

/** Mensaje principal y detalle técnico por separado (DC-CIERRE-FUNCIONAL-04: sin HTTP en el texto principal). */
export function partesM4(e: unknown, generico409: string): { texto: string; detalle: string } {
  const fallo = aFalloAcademico(e);
  const texto =
    (fallo.codigo && MENSAJES_M4[fallo.codigo]) ||
    (fallo.estado === 409 ? generico409 : mensajeFallo(fallo));
  return { texto, detalle: detalleTecnico(fallo) };
}

/** Convocatoria vigente: sin retiro. */
export function convocatoriaVigente(c: Convocatoria): boolean {
  return !c.fechaRetiro;
}

/**
 * Texto de confirmación de un cambio de estado. Advierte, no impide: iniciar sin convocados es válido para M4
 * (DC-CIERRE-FUNCIONAL-04 prohíbe convertir la advertencia en una restricción nueva).
 */
export function confirmacionCambioEstado(
  nuevo: EstadoSesion,
  convocados: number | null,
  intentosEnCurso: number | null,
): string {
  if (nuevo === 'EnCurso') {
    const consecuencia =
      'Al iniciarla ya no podrás convocar a más estudiantes ni cambiar la programación (M4 solo lo admite antes de iniciar).';
    if (convocados === null)
      return `No se pudo verificar cuántos estudiantes están convocados. ${consecuencia} ¿Iniciar la sesión?`;
    if (convocados === 0)
      return `Esta sesión no tiene estudiantes convocados: si la inicias, nadie podrá participar. ${consecuencia} ¿Iniciar de todos modos?`;
    return `La sesión tiene ${convocados} ${convocados === 1 ? 'estudiante convocado' : 'estudiantes convocados'}. ${consecuencia} ¿Iniciar la sesión?`;
  }
  const efecto =
    'Finalizar no cierra los intentos vigentes (conservan su tiempo límite) ni asigna calificaciones: la evaluación se hace después en M6.';
  if (intentosEnCurso === null)
    return `No se pudo verificar si hay intentos en curso. ${efecto} ¿Finalizar la sesión?`;
  if (intentosEnCurso > 0)
    return `Hay ${intentosEnCurso} ${intentosEnCurso === 1 ? 'estudiante con un intento' : 'estudiantes con intentos'} en curso. ${efecto} ¿Finalizar la sesión?`;
  return `No hay intentos en curso. ${efecto} ¿Finalizar la sesión?`;
}

/** `datetime-local` (hora local del navegador) → instante ISO-8601 UTC que espera `Instant`. */
export function aInstante(local: string): string | null {
  if (!local) return null;
  const fecha = new Date(local);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
}

/** Instante ISO → valor para `datetime-local` en hora local. */
export function aLocal(instante: string): string {
  const fecha = new Date(instante);
  if (Number.isNaN(fecha.getTime())) return '';
  const desfase = fecha.getTimezoneOffset() * 60000;
  return new Date(fecha.getTime() - desfase).toISOString().slice(0, 16);
}

function rangoFechas(grupo: AbstractControl): ValidationErrors | null {
  const inicio = aInstante(grupo.get('fechaInicio')?.value ?? '');
  const fin = aInstante(grupo.get('fechaFin')?.value ?? '');
  return inicio && fin && fin <= inicio ? { rango: true } : null;
}

/** Solo presenta el valor publicado por M4; no traduce ni infiere reglas. */
export const ETIQUETA_ESTADO: Readonly<Record<EstadoSesion, string>> = {
  SinIniciar: 'Sin iniciar',
  EnCurso: 'En curso',
  Finalizado: 'Finalizado',
};

/**
 * FE-53-D. Programación académica en M4. Las transiciones de estado, la exigencia de caso
 * publicado y el permiso `GESTIONAR_SESION` los aplica el Backend; Angular solo envía la solicitud
 * y muestra la respuesta real (incluidos los 409 de transición inválida).
 */
@Component({
  selector: 'app-panel-sesiones-m4',
  imports: [ReactiveFormsModule, PanelParticipacionesDc92, PanelRecuperacionValores, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './panel-sesiones-m4.html',
  styleUrls: [
    './panel-academico.css',
    './panel-academico-tablas.css',
    './panel-academico-sesiones.css',
  ],
})
export class PanelSesionesM4 {
  private readonly api = inject(SesionesM4Api);
  private readonly apiCasos = inject(CasosM3Api);
  private readonly sesion = inject(SesionPersonalM1);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly casos = inject(CasosSesionStore);
  private readonly apiParticipaciones = inject(ParticipacionesDc92Api);
  /** DD-09 habilitada en el entorno (en QA sí): seguimiento por estudiante en el detalle. */
  protected readonly seguimientoHabilitado = inject(CAPACIDADES_DC99).consultaParticipaciones;

  /** DC-CIERRE-FUNCIONAL-04: el dashboard carga «Mis sesiones» al verificar la sesión (también tras recargar). */
  readonly cargarAlIniciar = input(false);

  /** DC-CIERRE-FUNCIONAL-04: «Mis sesiones», «Programar sesión» y «Detalle de la sesión». */
  protected readonly vista = signal<VistaSesiones>('mis-sesiones');
  protected readonly busqueda = signal('');
  protected readonly filtroEstado = signal<EstadoSesion | 'todas'>('todas');
  /** Convocados vigentes por sesión según M4 (`null`: no se pudo consultar). */
  protected readonly convocadosPorSesion = signal<Readonly<Record<string, number | null>>>({});
  /** Convocados de la sesión del detalle, siempre leídos del servidor (no de caché). */
  protected readonly convocados = signal<readonly ConvocadoSesion[] | null>(null);
  protected readonly falloConvocados = signal<string | null>(null);
  protected readonly falloSeguimiento = signal(false);
  protected readonly etiquetaParticipacion = (v: string) =>
    etiquetaCatalogo(ETIQUETA_PARTICIPACION, v);
  protected readonly etiquetaEvaluacion = (v: string) => etiquetaCatalogo(ETIQUETA_EVALUACION, v);
  protected readonly estados: readonly EstadoSesion[] = ['SinIniciar', 'EnCurso', 'Finalizado'];

  protected readonly visibles = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const estado = this.filtroEstado();
    return (this.sesiones() ?? []).filter(
      (s) =>
        (estado === 'todas' || s.estado === estado) &&
        (!q ||
          s.titulo.toLowerCase().includes(q) ||
          this.tituloCaso(s.casoId).toLowerCase().includes(q)),
    );
  });

  protected readonly resumenConvocados = computed(() => {
    const lista = this.convocados();
    if (!lista) return null;
    const vigentes = lista.filter((c) => convocatoriaVigente(c.convocatoria));
    const conSeguimiento = vigentes.filter((c) => c.participacion);
    return {
      convocados: vigentes.length,
      enCurso: conSeguimiento.filter(
        (c) => c.participacion!.estadoParticipacion === 'PARTICIPACION_INICIADA',
      ).length,
      finalizados: conSeguimiento.filter(
        (c) => c.participacion!.estadoParticipacion === 'PARTICIPACION_FINALIZADA',
      ).length,
      publicadas: conSeguimiento.filter((c) => c.participacion!.estadoEvaluacion === 'PUBLICADA')
        .length,
      seguimiento: this.seguimientoHabilitado && !this.falloSeguimiento(),
    };
  });

  protected mostrar(v: VistaSesiones): void {
    this.vista.set(v);
  }

  protected duracion(segundos: number): string {
    return `${Math.round(segundos / 60)} min`;
  }

  protected convocadosDe(id: string): string {
    const n = this.convocadosPorSesion()[id];
    return n === undefined ? '…' : n === null ? '—' : String(n);
  }

  protected estadoConvocatoria(c: Convocatoria): string {
    if (c.fechaRetiro) return `Retirado (${this.fecha(c.fechaRetiro)})`;
    return c.estadoAutorizacion ?? 'Convocado';
  }

  /** Recuento de convocados vigentes por sesión (M4, una consulta por sesión listada). */
  private contarConvocados(lista: readonly SesionAcademica[]): void {
    if (lista.length === 0) {
      this.convocadosPorSesion.set({});
      return;
    }
    forkJoin(
      lista.map((s) =>
        this.api.convocatorias(s.id).pipe(
          map((c) => [s.id, c.filter(convocatoriaVigente).length] as const),
          catchError(() => of([s.id, null] as const)),
        ),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((pares) => this.convocadosPorSesion.set(Object.fromEntries(pares)));
  }

  /** Convocados del detalle: M4 (nombre, correo, convocatoria) + DD-09 (participación, intentos, evaluación). */
  protected cargarConvocados(s: SesionAcademica): void {
    this.convocados.set(null);
    this.falloConvocados.set(null);
    this.falloSeguimiento.set(false);
    const seguimiento: Observable<FilaParticipacion[] | null> = this.seguimientoHabilitado
      ? this.apiParticipaciones.participaciones(s.id).pipe(
          catchError(() => {
            this.falloSeguimiento.set(true);
            return of(null);
          }),
        )
      : of(null);
    forkJoin([this.api.convocatorias(s.id), seguimiento])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([convocatorias, filas]) => {
          if (this.seleccionada()?.id !== s.id) return;
          const porConvocatoria = new Map(
            (filas ?? []).map((f) => [f.idConvocatoria.toLowerCase(), f]),
          );
          this.convocados.set(
            convocatorias.map((c) => ({
              convocatoria: c,
              participacion: porConvocatoria.get(c.id.toLowerCase()) ?? null,
            })),
          );
          this.convocadosPorSesion.update((m) => ({
            ...m,
            [s.id]: convocatorias.filter(convocatoriaVigente).length,
          }));
        },
        error: (e: unknown) =>
          this.falloConvocados.set(partesM4(e, 'No se pudo consultar a los convocados.').texto),
      });
  }

  protected readonly siguiente = SIGUIENTE_ESTADO;
  protected readonly admiteCambios = admiteCambios;
  protected readonly etiqueta = ETIQUETA_ESTADO;
  /** DC-UX-LIVING-MASTER-01 (V6): insignia de cada estado de M4. */
  protected readonly insignia: Readonly<Record<EstadoSesion, string>> = {
    SinIniciar: 'lx-insignia lx-insignia--info',
    EnCurso: 'lx-insignia lx-insignia--acento',
    Finalizado: 'lx-insignia lx-insignia--neutra',
  };
  protected readonly sesionValida = computed(() => this.sesion.estado().tipo === 'valida');
  protected readonly sesiones = signal<readonly SesionAcademica[] | null>(null);
  protected readonly seleccionada = signal<SesionAcademica | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly aviso = signal<Aviso>(null);
  /** FE-55: caso y sesión activos compartidos por URL con casos y convocatorias. */
  private readonly paramCaso = new ParametroRecorrido(PARAM_CASO);
  private readonly paramSesion = new ParametroRecorrido(PARAM_SESION);
  private sesionPendiente: string | null = null;

  /** Casos recordados en la sesión; solo los PUBLICADOS los acepta M4 (lo valida el servidor). */
  protected readonly casosPublicados = computed(() =>
    this.casos.casos().filter((c) => c.estado === 'PUBLICADO'),
  );
  protected readonly casosNoPublicados = computed(() =>
    this.casos.casos().filter((c) => c.estado !== 'PUBLICADO'),
  );
  /** DC-CIERRE-DOCENTE-01: los casos propios se cargan del listado M3 para elegirlos por título. */
  protected readonly listadoCasos = this.casos.listadoHabilitado;
  protected readonly cargandoCasos = this.casos.cargandoListado;
  protected readonly falloCasos = this.casos.falloListado;
  protected readonly tituloCasoElegido = computed(
    () => this.casosPublicados().find((c) => c.idCaso === this.casoParaProgramar())?.titulo ?? null,
  );

  /** Título del caso de una sesión, si es uno de los casos propios cargados; nunca el identificador. */
  protected tituloCaso(idCaso: string): string {
    const id = idCaso.toLowerCase();
    return (
      this.casos.casos().find((c) => c.idCaso.toLowerCase() === id)?.titulo ?? 'Caso publicado'
    );
  }

  protected cargarCasos(): void {
    if (this.sesionValida()) this.casos.cargarListado();
  }

  constructor() {
    // DC-CIERRE-DOCENTE-02: el listado se pide cuando la sesión queda verificada (también tras recargar).
    effect(() => {
      if (this.sesionValida()) untracked(() => this.casos.asegurarListado());
    });
    // DC-CIERRE-FUNCIONAL-04: «Mis sesiones» se carga sola al verificar la sesión (también tras recargar).
    effect(() => {
      if (this.sesionValida() && this.cargarAlIniciar())
        untracked(() => {
          if (this.sesiones() === null && !this.ocupado()) this.listar();
        });
    });
    this.paramSesion
      .invalidaciones()
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.ocupado()) this.sesionPendiente = SELECCION_INVALIDADA;
        else this.sesionPendiente = null;
        this.seleccionada.set(null);
      });

    // El caso de la URL solo rellena el campo: no se consulta M3 ni se presupone publicado.
    this.paramCaso
      .cambios()
      .pipe(takeUntilDestroyed())
      .subscribe((id) => {
        const campo = this.formCrear.controls.casoId;
        if (uuidDeParametro(campo.value) !== id) campo.setValue(id);
        // DC-CIERRE-FUNCIONAL-04: llegar con un caso (p. ej. desde «Publicación») es para programarlo.
        if (!this.seleccionada()) this.vista.set('programar');
      });
    this.paramCaso
      .invalidaciones()
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.formCrear.controls.casoId.setValue(''));
    this.paramSesion
      .cambios()
      .pipe(takeUntilDestroyed())
      .subscribe((id) => {
        if (this.ocupado()) {
          this.sesionPendiente = id;
          if (this.seleccionada()?.id.toLowerCase() !== id) this.seleccionada.set(null);
        } else if (this.seleccionada()?.id.toLowerCase() !== id) this.consultar(id);
      });
  }

  protected readonly formCrear = new FormGroup(
    {
      casoId: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.pattern(UUID_RE)],
      }),
      titulo: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(150)],
      }),
      mensajePersonalizado: new FormControl('', { nonNullable: true }),
      fechaInicio: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      fechaFin: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      minutosMaximos: new FormControl<number | null>(30, {
        validators: [Validators.required, Validators.min(1)],
      }),
      lugarFisico: new FormControl('', {
        nonNullable: true,
        validators: [Validators.maxLength(200)],
      }),
    },
    { validators: rangoFechas },
  );

  protected readonly casoParaProgramar = toSignal(this.formCrear.controls.casoId.valueChanges, {
    initialValue: this.formCrear.controls.casoId.value,
  });

  protected readonly formEditar = new FormGroup(
    {
      titulo: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(150)],
      }),
      mensajePersonalizado: new FormControl('', { nonNullable: true }),
      fechaInicio: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      fechaFin: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      lugarFisico: new FormControl('', {
        nonNullable: true,
        validators: [Validators.maxLength(200)],
      }),
    },
    { validators: rangoFechas },
  );

  protected listar(avisoFinal: Aviso = null): void {
    this.iniciar();
    this.api
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.sesiones.set(lista);
          this.contarConvocados(lista);
          const sel = this.seleccionada();
          if (sel) this.seleccionar(lista.find((s) => s.id === sel.id) ?? null);
          this.terminar(avisoFinal);
        },
        error: (e: unknown) => this.fallar(e),
      });
  }

  /**
   * DC-CIERRE-AJUSTE-03: abre el detalle de la sesión y lleva al docente a «Evaluaciones y resultados» (el mismo
   * módulo de evaluación del detalle, sin duplicarlo).
   */
  protected verEvaluaciones(id: string): void {
    this.irAEvaluaciones = true;
    this.consultar(id);
  }
  private irAEvaluaciones = false;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected consultar(id: string): void {
    if (this.seleccionada()?.id.toLowerCase() !== id.toLowerCase()) this.seleccionada.set(null);
    this.iniciar();
    this.api
      .consultar(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (s) => {
          this.seleccionar(s);
          this.terminar(null);
        },
        error: (e: unknown) => {
          this.irAEvaluaciones = false;
          this.fallar(e);
        },
      });
  }

  protected crear(): void {
    this.formCrear.markAllAsTouched();
    if (this.formCrear.invalid || this.ocupado()) return;
    const v = this.formCrear.getRawValue();
    const inicio = aInstante(v.fechaInicio);
    const fin = aInstante(v.fechaFin);
    if (!inicio || !fin) return;
    this.iniciar();
    const idCaso = v.casoId.trim();
    const recordado = this.casos.casos().some((caso) => caso.idCaso === idCaso.toLowerCase());
    const verificarCaso: Observable<Versionado<CasoDocente> | null> = recordado
      ? this.apiCasos.consultar(idCaso)
      : of(null);
    verificarCaso
      .pipe(
        switchMap((version) => {
          if (version) {
            this.casos.recordar(version.datos);
            if (version.datos.estado !== 'PUBLICADO') {
              this.terminar({
                tipo: 'error',
                texto: 'El caso ya no está publicado. Elige otro caso para programar la sesión.',
              });
              return EMPTY;
            }
          }
          return this.api.crear({
            casoId: idCaso,
            titulo: v.titulo.trim(),
            mensajePersonalizado: v.mensajePersonalizado.trim() || null,
            fechaInicio: inicio,
            fechaFin: fin,
            tiempoMaximoParticipacionSegundos: Math.round((v.minutosMaximos ?? 0) * 60),
            lugarFisico: v.lugarFisico.trim() || null,
          });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (s) => {
          this.seleccionar(s);
          this.formCrear.reset({
            casoId: '',
            titulo: '',
            mensajePersonalizado: '',
            fechaInicio: '',
            fechaFin: '',
            minutosMaximos: 30,
            lugarFisico: '',
          });
          // Persistencia: se recarga el listado del servidor.
          this.listar({
            tipo: 'exito',
            texto: `Sesión programada en estado ${ETIQUETA_ESTADO[s.estado]}.`,
          });
        },
        error: (e: unknown) => this.fallar(e),
      });
  }

  protected guardarEdicion(): void {
    const s = this.seleccionada();
    this.formEditar.markAllAsTouched();
    if (!s || this.formEditar.invalid || this.ocupado() || !admiteCambios(s.estado)) return;
    const v = this.formEditar.getRawValue();
    const inicio = aInstante(v.fechaInicio);
    const fin = aInstante(v.fechaFin);
    if (!inicio || !fin) return;
    this.iniciar();
    this.api
      .actualizar(s.id, {
        titulo: v.titulo.trim(),
        mensajePersonalizado: v.mensajePersonalizado.trim() || null,
        fechaInicio: inicio,
        fechaFin: fin,
        lugarFisico: v.lugarFisico.trim() || null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () =>
          this.listar({ tipo: 'exito', texto: 'Programación actualizada por el servidor.' }),
        error: (e: unknown) => this.fallar(e),
      });
  }

  protected cambiarEstado(nuevo: EstadoSesion): void {
    const s = this.seleccionada();
    if (!s || this.ocupado() || SIGUIENTE_ESTADO[s.estado] !== nuevo) return;
    const resumen = this.resumenConvocados();
    const pregunta = confirmacionCambioEstado(
      nuevo,
      resumen ? resumen.convocados : null,
      resumen?.seguimiento ? resumen.enCurso : null,
    );
    if (!window.confirm(pregunta)) return;
    this.iniciar();
    this.api
      .cambiarEstado(s.id, nuevo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) =>
          this.listar({
            tipo: 'exito',
            texto: `Estado actualizado por el servidor: ${ETIQUETA_ESTADO[r.estado]}.`,
          }),
        error: (e: unknown) => this.fallar(e),
      });
  }

  protected seleccionar(s: SesionAcademica | null): void {
    if (this.sesionPendiente && s?.id.toLowerCase() !== this.sesionPendiente) return;
    this.seleccionada.set(s);
    if (!s) return;
    this.paramSesion.fijar(s.id);
    this.vista.set('detalle');
    if (this.irAEvaluaciones) {
      this.irAEvaluaciones = false;
      setTimeout(() => {
        const destino = this.host.nativeElement.querySelector<HTMLElement>(
          '#evaluaciones-y-resultados',
        );
        destino?.scrollIntoView({ block: 'start' });
        destino?.focus({ preventScroll: true });
      });
    }
    // Siempre del servidor: los convocados no dependen de la caché de Angular.
    this.cargarConvocados(s);
    this.formEditar.reset({
      titulo: s.titulo,
      mensajePersonalizado: s.mensajePersonalizado ?? '',
      fechaInicio: aLocal(s.fechaInicio),
      fechaFin: aLocal(s.fechaFin),
      lugarFisico: s.lugarFisico ?? '',
    });
  }

  protected usarCaso(idCaso: string): void {
    if (this.ocupado() || this.formCrear.controls.casoId.value === idCaso) return;
    if (
      this.hayDatosSinGuardar() &&
      !window.confirm('Hay datos sin guardar. ¿Quieres cambiar el caso de la sesión?')
    )
      return;
    this.formCrear.controls.casoId.setValue(idCaso);
    this.formCrear.controls.casoId.markAsDirty();
    this.paramCaso.fijar(idCaso);
  }

  private hayDatosSinGuardar(): boolean {
    return Object.entries(this.formCrear.controls).some(
      ([nombre, campo]) => nombre !== 'casoId' && campo.dirty,
    );
  }

  @HostListener('window:beforeunload', ['$event'])
  protected protegerFormulario(evento: BeforeUnloadEvent): void {
    if (this.hayDatosSinGuardar() || this.formEditar.dirty) evento.preventDefault();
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
      this.consultar(pendiente);
      return;
    }
    this.aviso.set(aviso);
  }

  private fallar(e: unknown): void {
    this.terminar({
      tipo: 'error',
      ...partesM4(
        e,
        'El servidor rechazó la operación por una regla académica (por ejemplo, caso no publicado o transición de estado no permitida).',
      ),
    });
  }
}
