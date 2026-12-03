import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { catchError, map, of, switchMap, throwError } from 'rxjs';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { aFalloAcademico, detalleTecnico, esUuid, mensajeFallo, UUID_RE } from './academico-http';
import {
  CasoContenido,
  CasosM3Api,
  GuardarRubrica,
  PreguntaContenido,
  Rubrica,
} from './casos-m3.api';
import { CasosSesionStore } from './casos-sesion.store';
import { PARAM_CASO, ParametroRecorrido, SELECCION_INVALIDADA } from './contexto-recorrido';

/** `detalle`: dato técnico secundario (HTTP y código); nunca es el mensaje principal. */
type Aviso = { tipo: 'exito' | 'error' | 'info'; texto: string; detalle?: string } | null;

const MENSAJES_RUBRICA: Readonly<Record<string, string>> = {
  RUBRIC_SAVE_REQUIRES_DRAFT: 'La rúbrica solo puede guardarse mientras el caso está en borrador.',
  INCOMPLETE_RUBRIC: 'La rúbrica está incompleta.',
  INVALID_QUESTION: 'Alguna pregunta asociada no pertenece al caso.',
  ELEMENT_NOT_IN_CASE: 'Algún elemento no pertenece al caso.',
  STALE_CASE:
    'El caso cambió desde la última consulta. Vuelve a cargar la rúbrica antes de guardar.',
  IF_MATCH_REQUIRED: 'Falta la versión del caso. Carga la rúbrica antes de guardar.',
  EVALUABLE_CONTENT_LOCKED: 'El contenido evaluable está bloqueado.',
  // DC-CIERRE-AJUSTE-01: M3 responde este código sin indicar el campo; se enumeran sus reglas reales.
  INVALID_CASE_REQUEST:
    'El servidor rechazó la rúbrica. Comprueba: nombre obligatorio (máx. 150 caracteres); nombres cortos de criterio sin repetir; puntaje de cada criterio entero y mayor que 0; ponderación, puntaje total y valor de cada pregunta mayores que 0 y con 2 decimales como máximo.',
};

/**
 * DC-CIERRE-AJUSTE-01: reglas reales de M3 (RubricaStructureValidation.requirePositiveNumeric8_2), sin añadir otras:
 * mayor que 0, hasta 999 999,99 y 2 decimales como máximo. Vacío lo decide el validador `required` si aplica.
 */
const MAXIMO_NUMERIC_8_2 = 999_999.99;
function decimalPositivo(c: AbstractControl): ValidationErrors | null {
  const v: unknown = c.value;
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return { numero: true };
  if (n <= 0) return { positivo: true };
  if (n > MAXIMO_NUMERIC_8_2) return { maximo: true };
  if (!/^\d+(\.\d{1,2})?$/.test(String(n))) return { decimales: true };
  return null;
}
/** Puntaje de criterio: M3 lo lee como entero exacto (`intValueExact`) y exige que sea mayor que 0. */
function enteroPositivo(c: AbstractControl): ValidationErrors | null {
  const v: unknown = c.value;
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return { numero: true };
  if (!Number.isInteger(n)) return { entero: true };
  if (n <= 0) return { positivo: true };
  if (n > 2_147_483_647) return { maximoEntero: true };
  return null;
}
/** M3 rechaza los textos obligatorios formados solo por espacios (`isBlank`). */
function textoNoVacio(c: AbstractControl): ValidationErrors | null {
  return typeof c.value === 'string' && c.value.length > 0 && c.value.trim() === ''
    ? { required: true }
    : null;
}
/** M3 exige nombres cortos de criterio únicos (se comparan tal como se envían, sin espacios en los extremos). */
function idsUnicos(a: AbstractControl): ValidationErrors | null {
  const ids = (a as FormArray<FormGroup<{ id: FormControl<string> }>>).controls
    .map((c) => c.controls.id.value.trim())
    .filter(Boolean);
  return new Set(ids).size === ids.length ? null : { idRepetido: true };
}
/** Una pregunta asociada necesita criterio y valor; la frontend nunca descarta en silencio un dato a medias. */
function asociacionCompleta(g: AbstractControl): ValidationErrors | null {
  const { criterio, valor } = (g as FormGroup).getRawValue() as {
    criterio: string;
    valor: number | null;
  };
  if (criterio && (valor === null || (valor as unknown) === '')) return { valorRequerido: true };
  if (!criterio && valor !== null && (valor as unknown) !== '') return { criterioRequerido: true };
  return null;
}

function criterioForm(c?: {
  id: string;
  descripcion: string;
  puntaje: number | null;
  ponderacion: number | null;
}) {
  return new FormGroup({
    id: new FormControl(c?.id ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(60), textoNoVacio],
    }),
    descripcion: new FormControl(c?.descripcion ?? '', {
      nonNullable: true,
      validators: [Validators.required, textoNoVacio],
    }),
    puntaje: new FormControl<number | null>(c?.puntaje ?? null, {
      validators: [Validators.required, enteroPositivo],
    }),
    ponderacion: new FormControl<number | null>(c?.ponderacion ?? null, {
      validators: [decimalPositivo],
    }),
  });
}

const redondear2 = (n: number) => Math.round(n * 100) / 100;
const numeroValido = (v: unknown) =>
  v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : 0;

/**
 * FE-53-C. Rúbrica de un caso. Guarda con `If-Match` y conserva el ETag devuelto; un 412 o 428
 * bloquea el guardado hasta recargar (no se sobrescriben cambios concurrentes).
 */
@Component({
  selector: 'app-panel-rubrica-m3',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './panel-rubrica-m3.html',
  styleUrl: './panel-academico.css',
})
export class PanelRubricaM3 {
  private readonly api = inject(CasosM3Api);
  private readonly sesion = inject(SesionPersonalM1);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly store = inject(CasosSesionStore);

  protected readonly sesionValida = computed(() => this.sesion.estado().tipo === 'valida');
  protected readonly idCaso = signal<string | null>(null);
  protected readonly contenido = signal<CasoContenido | null>(null);
  protected readonly rubrica = signal<Rubrica | null>(null);
  protected readonly etag = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly aviso = signal<Aviso>(null);
  protected readonly requiereRecarga = signal(false);
  /** FE-55: caso activo compartido por URL con casos, contenido y sesiones. */
  private readonly paramCaso = new ParametroRecorrido(PARAM_CASO);
  private casoPendiente: string | null = null;

  /** DC-CIERRE-DOCENTE-02: con listado M3 no se pide el identificador del caso. */
  protected readonly listadoHabilitado = this.store.listadoHabilitado;

  constructor() {
    // DC-CIERRE-DOCENTE-02: el listado se pide cuando la sesión queda verificada (también tras recargar).
    effect(() => {
      if (this.sesionValida()) untracked(() => this.store.asegurarListado());
    });
    this.paramCaso
      .invalidaciones()
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.ocupado()) this.casoPendiente = SELECCION_INVALIDADA;
        else this.casoPendiente = null;
        this.idCaso.set(null);
        this.contenido.set(null);
        this.rubrica.set(null);
        this.etag.set(null);
      });

    this.paramCaso
      .cambios()
      .pipe(takeUntilDestroyed())
      .subscribe((id) => {
        if (this.ocupado()) {
          this.casoPendiente = id;
          if (this.idCaso()?.toLowerCase() !== id) {
            this.idCaso.set(null);
            this.contenido.set(null);
            this.rubrica.set(null);
            this.etag.set(null);
          }
        } else if (this.idCaso()?.toLowerCase() !== id) this.cargar(id);
      });
  }

  protected readonly preguntas = computed<readonly PreguntaContenido[]>(
    () => this.contenido()?.escenarios.flatMap((e) => e.preguntas) ?? [],
  );

  protected readonly formCaso = new FormGroup({
    idCaso: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(UUID_RE)],
    }),
  });

  protected readonly form = new FormGroup({
    nombre: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(150)],
    }),
    descripcion: new FormControl('', { nonNullable: true }),
    puntajeTotal: new FormControl<number | null>(null, { validators: [decimalPositivo] }),
    criterios: new FormArray<ReturnType<typeof criterioForm>>([], { validators: [idsUnicos] }),
    /** Por pregunta: criterio asociado y valor. Vacío = sin asociar. */
    asociaciones: new FormArray<
      FormGroup<{
        idPregunta: FormControl<string>;
        criterio: FormControl<string>;
        valor: FormControl<number | null>;
      }>
    >([]),
  });

  protected cargarPorId(): void {
    this.formCaso.markAllAsTouched();
    if (this.formCaso.invalid) return;
    this.cargar(this.formCaso.controls.idCaso.value.trim());
  }

  protected cargar(idCaso: string): void {
    if (!esUuid(idCaso) || this.ocupado()) return;
    if (this.idCaso()?.toLowerCase() !== idCaso.toLowerCase()) {
      this.idCaso.set(null);
      this.contenido.set(null);
      this.rubrica.set(null);
      this.etag.set(null);
    }
    this.iniciar();
    const rubrica$ = this.api.rubrica(idCaso).pipe(
      map((r) => ({ rubrica: r.datos as Rubrica | null, etag: r.etag })),
      catchError((e: unknown) => {
        const f = aFalloAcademico(e);
        return f.codigo === 'RUBRIC_NOT_FOUND'
          ? of({ rubrica: null, etag: null })
          : throwError(() => f);
      }),
    );
    // El contenido aporta las preguntas y la versión del caso (mismo ETag que exige el guardado).
    this.api
      .contenido(idCaso)
      .pipe(switchMap((contenido) => rubrica$.pipe(map((rubrica) => ({ contenido, rubrica })))))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ contenido, rubrica }) => {
          if (this.casoPendiente && this.casoPendiente !== idCaso.toLowerCase()) {
            this.terminar(null);
            return;
          }
          if (
            rubrica.rubrica &&
            (!contenido.etag || !rubrica.etag || contenido.etag !== rubrica.etag)
          ) {
            this.requiereRecarga.set(true);
            this.terminar({
              tipo: 'error',
              texto: 'El caso cambió durante la consulta. Vuelve a cargar la rúbrica.',
            });
            return;
          }
          this.idCaso.set(idCaso);
          this.contenido.set(contenido.datos);
          this.store.recordar(contenido.datos);
          this.paramCaso.fijar(idCaso);
          this.aplicar(rubrica.rubrica, rubrica.etag ?? contenido.etag);
          this.terminar(
            rubrica.rubrica
              ? null
              : {
                  tipo: 'info',
                  texto: 'El caso todavía no tiene rúbrica. Puedes definirla y guardarla.',
                },
          );
        },
        error: (e: unknown) => this.fallar(e),
      });
  }

  /** DC-CIERRE-DOCENTE-03: dentro del constructor el caso ya se eligió en «Información general». */
  readonly enConstructor = input(false);

  protected agregarCriterio(): void {
    // Nombre corto propuesto (editable); se usa para asociar preguntas al criterio.
    const usados = new Set(this.form.controls.criterios.controls.map((c) => c.controls.id.value));
    let n = this.form.controls.criterios.length + 1;
    while (usados.has(`Criterio ${n}`)) n++;
    this.form.controls.criterios.push(
      criterioForm({ id: `Criterio ${n}`, descripcion: '', puntaje: null, ponderacion: null }),
    );
  }

  protected quitarCriterio(i: number): void {
    this.form.controls.criterios.removeAt(i);
  }

  protected guardar(): void {
    const idCaso = this.idCaso();
    const etag = this.etag();
    this.form.markAllAsTouched();
    this.intentoGuardar.set(this.form.invalid);
    if (this.form.invalid) this.enfocarPrimerError();
    if (!idCaso || this.form.invalid || this.ocupado() || this.requiereRecarga()) return;
    if (!etag) {
      this.aviso.set({ tipo: 'error', texto: MENSAJES_RUBRICA['IF_MATCH_REQUIRED'] });
      return;
    }
    const v = this.form.getRawValue();
    const cuerpo: GuardarRubrica = {
      nombre: v.nombre.trim(),
      descripcion: v.descripcion.trim() || null,
      puntajeTotal: v.puntajeTotal,
      criterios: v.criterios.map((c) => ({
        id: c.id.trim(),
        descripcion: c.descripcion.trim(),
        puntaje: c.puntaje ?? 0,
        ponderacion: c.ponderacion,
      })),
      preguntas: v.asociaciones
        .filter((a) => a.criterio !== '' && a.valor !== null)
        .map((a) => ({
          idPregunta: a.idPregunta,
          criterio: a.criterio,
          valorPregunta: a.valor as number,
        })),
    };
    this.iniciar();
    this.api
      .guardarRubrica(idCaso, cuerpo, etag)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ datos, etag: nuevo }) => {
          if (this.casoPendiente && this.casoPendiente !== idCaso.toLowerCase()) {
            this.terminar(null);
            return;
          }
          this.aplicar(datos, nuevo);
          this.terminar({
            tipo: 'exito',
            texto: `Rúbrica guardada por el servidor (${datos.completa ? 'completa' : 'incompleta'}).`,
          });
        },
        error: (e: unknown) => this.fallar(e),
      });
  }

  protected nombrePregunta(id: string): string {
    return this.preguntas().find((p) => p.idPregunta === id)?.enunciado ?? id;
  }

  /** DC-CIERRE-AJUSTE-01: el resumen de errores aparece tras intentar guardar con el formulario inválido. */
  protected readonly intentoGuardar = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Mensaje específico del campo, visible en cuanto se edita o se intenta guardar. */
  protected mensaje(control: AbstractControl | null): string | null {
    if (!control || !(control.touched || control.dirty) || !control.errors) return null;
    const e = control.errors;
    if (e['required']) return 'Este campo es obligatorio.';
    if (e['maxlength']) return `Admite como máximo ${e['maxlength'].requiredLength} caracteres.`;
    if (e['numero']) return 'Escribe un número válido.';
    if (e['entero']) return 'Debe ser un número entero, sin decimales (por ejemplo, 4).';
    if (e['positivo']) return 'Debe ser mayor que 0.';
    if (e['decimales']) return 'Admite como máximo 2 decimales (por ejemplo, 0.35).';
    if (e['maximo']) return 'El valor máximo es 999999.99.';
    if (e['maximoEntero']) return 'El número es demasiado grande.';
    return 'Valor no válido.';
  }

  protected idRepetido(i: number): boolean {
    const ids = this.form.controls.criterios.controls.map((c) => c.controls.id.value.trim());
    return !!ids[i] && ids.indexOf(ids[i]) !== i;
  }

  protected mensajeAsociacion(i: number): string | null {
    const g = this.form.controls.asociaciones.at(i);
    if (!(g.touched || g.dirty)) return null;
    if (g.errors?.['valorRequerido']) return 'Indica el valor de la pregunta para asociarla al criterio.';
    if (g.errors?.['criterioRequerido']) return 'Elige un criterio o deja vacío el valor.';
    return this.mensaje(g.controls.valor);
  }

  /**
   * DC-CIERRE-AJUSTE-03: M6 (PESOS_INCOMPLETOS) solo evalúa si cada pregunta tiene valor > 0 en la rúbrica. Una fila
   * cuenta cuando se enviará al guardar (criterio elegido y valor válido).
   */
  protected conValor(i: number): boolean {
    const a = this.form.controls.asociaciones.at(i);
    return !!a.controls.criterio.value && numeroValido(a.controls.valor.value) > 0 && a.valid;
  }
  protected preguntasConValor(): number {
    return this.form.controls.asociaciones.controls.filter((_, i) => this.conValor(i)).length;
  }

  /** Sumas informativas: M3 no exige que coincidan con el puntaje total ni con un valor fijo. */
  protected sumaPuntajes(): number {
    return redondear2(
      this.form.controls.criterios.controls.reduce((s, c) => s + numeroValido(c.controls.puntaje.value), 0),
    );
  }
  protected sumaPonderaciones(): number {
    return redondear2(
      this.form.controls.criterios.controls.reduce((s, c) => s + numeroValido(c.controls.ponderacion.value), 0),
    );
  }
  protected sumaValores(): number {
    return redondear2(
      this.form.controls.asociaciones.controls
        .filter((a) => a.controls.criterio.value)
        .reduce((s, a) => s + numeroValido(a.controls.valor.value), 0),
    );
  }

  /** Lista de campos por corregir con su ubicación comprensible (rúbrica, criterio n, pregunta). */
  protected resumenErrores(): string[] {
    const r: string[] = [];
    const c = this.form.controls;
    const agregar = (lugar: string, ctl: AbstractControl) => {
      const m = ctl.errors ? this.mensaje(ctl) : null;
      if (m) r.push(`${lugar}: ${m}`);
    };
    agregar('Nombre de la rúbrica', c.nombre);
    agregar('Puntaje total', c.puntajeTotal);
    c.criterios.controls.forEach((g, i) => {
      const nombre = `Criterio ${i + 1}${g.controls.id.value.trim() ? ` («${g.controls.id.value.trim()}»)` : ''}`;
      agregar(`${nombre} · nombre corto`, g.controls.id);
      if (this.idRepetido(i)) r.push(`${nombre} · nombre corto: ya lo usa otro criterio.`);
      agregar(`${nombre} · descripción`, g.controls.descripcion);
      agregar(`${nombre} · puntaje`, g.controls.puntaje);
      agregar(`${nombre} · ponderación`, g.controls.ponderacion);
    });
    c.asociaciones.controls.forEach((g, i) => {
      const m = this.mensajeAsociacion(i);
      if (m) r.push(`Pregunta «${this.nombrePregunta(g.controls.idPregunta.value)}»: ${m}`);
    });
    return r;
  }

  private enfocarPrimerError(): void {
    queueMicrotask(() =>
      this.host.nativeElement
        .querySelector<HTMLElement>('form input.ng-invalid, form select.ng-invalid, form .ng-invalid input, form .ng-invalid select')
        ?.focus(),
    );
  }

  private aplicar(rubrica: Rubrica | null, etag: string | null): void {
    this.rubrica.set(rubrica);
    this.etag.set(etag);
    this.requiereRecarga.set(false);
    this.form.controls.criterios.clear();
    (rubrica?.criterios ?? []).forEach((c) => this.form.controls.criterios.push(criterioForm(c)));
    this.form.controls.asociaciones.clear();
    for (const p of this.preguntas()) {
      const a = rubrica?.preguntas.find((x) => x.idPregunta === p.idPregunta);
      this.form.controls.asociaciones.push(
        new FormGroup(
          {
            idPregunta: new FormControl(p.idPregunta, { nonNullable: true }),
            criterio: new FormControl(a?.criterio ?? '', { nonNullable: true }),
            valor: new FormControl<number | null>(a?.valorPregunta ?? null, {
              validators: [decimalPositivo],
            }),
          },
          { validators: [asociacionCompleta] },
        ),
      );
    }
    this.form.patchValue({
      nombre: rubrica?.nombre ?? '',
      descripcion: rubrica?.descripcion ?? '',
      puntajeTotal: rubrica?.puntajeTotal ?? null,
    });
    this.form.markAsUntouched();
    this.form.markAsPristine();
    this.intentoGuardar.set(false);
  }

  private iniciar(): void {
    this.ocupado.set(true);
    this.aviso.set(null);
  }

  private terminar(aviso: Aviso): void {
    this.ocupado.set(false);
    const pendiente = this.casoPendiente;
    this.casoPendiente = null;
    if (pendiente === SELECCION_INVALIDADA) return;
    if (pendiente && this.idCaso()?.toLowerCase() !== pendiente) {
      this.cargar(pendiente);
      return;
    }
    this.aviso.set(aviso);
  }

  private fallar(e: unknown): void {
    const fallo = aFalloAcademico(e);
    if (fallo.estado === 412 || fallo.estado === 428) this.requiereRecarga.set(true);
    const texto = (fallo.codigo && MENSAJES_RUBRICA[fallo.codigo]) || mensajeFallo(fallo);
    this.terminar({ tipo: 'error', texto, detalle: detalleTecnico(fallo) });
  }
}
