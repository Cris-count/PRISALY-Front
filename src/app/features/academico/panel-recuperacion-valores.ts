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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { CAPACIDADES_DC99 } from './capacidades-dc99';
import {
  EstadoRecuperacion,
  mensajeRecuperacion,
  RecuperacionValoresApi,
} from './recuperacion-valores.api';

type Aviso = { tipo: 'exito' | 'error'; texto: string } | null;

/** NUMERIC(8,2) positivo, como lo exige M3 (el servidor vuelve a validarlo). */
const VALOR = /^\d{1,6}([.,]\d{1,2})?$/;

export function valorValido(v: string): boolean {
  const t = v.trim();
  return VALOR.test(t) && Number(t.replace(',', '.')) > 0;
}

/**
 * DC-CIERRE-EVALUACION-FINAL-02 · «Completar valores de evaluación», dentro de «Evaluaciones y resultados».
 *
 * Reparación excepcional y de un solo uso para un caso publicado antes de que M3 exigiera el valor de cada pregunta:
 * solo aparece si el servidor confirma la elegibilidad (docente propietario, sin calificaciones, con preguntas sin
 * valor). No muestra respuestas de estudiantes ni propone valores: el docente escribe cada uno, justifica y confirma.
 */
@Component({
  selector: 'app-panel-recuperacion-valores',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './panel-recuperacion-valores.html',
  styleUrls: ['./panel-academico.css', './panel-academico-tablas.css'],
})
export class PanelRecuperacionValores {
  readonly idCaso = input<string | null>(null);

  private readonly api = inject(RecuperacionValoresApi);
  private readonly sesion = inject(SesionPersonalM1);
  private readonly capacidades = inject(CAPACIDADES_DC99);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly estado = signal<EstadoRecuperacion | null>(null);
  protected readonly abierto = signal(false);
  protected readonly valores = signal<Readonly<Record<string, string>>>({});
  protected readonly motivo = signal('');
  protected readonly confirmado = signal(false);
  protected readonly enviando = signal(false);
  protected readonly aviso = signal<Aviso>(null);

  protected readonly validos = computed(() => {
    const e = this.estado();
    const v = this.valores();
    return !!e && e.preguntasSinValor.every((p) => valorValido(v[p.idPregunta] ?? ''));
  });
  protected readonly largoMotivo = computed(() => [...this.motivo().trim()].length);
  protected readonly motivoValido = computed(
    () => this.largoMotivo() >= 10 && this.largoMotivo() <= 2000,
  );
  /** Total de puntos de la rúbrica: valores ya registrados más los que el docente escribe (solo los válidos). */
  protected readonly total = computed(() => {
    const e = this.estado();
    if (!e) return 0;
    const v = this.valores();
    const nuevos = e.preguntasSinValor
      .map((p) => v[p.idPregunta] ?? '')
      .filter(valorValido)
      .reduce((s, x) => s + Number(x.trim().replace(',', '.')), 0);
    return Math.round((e.totalRegistrado + nuevos) * 100) / 100;
  });
  protected readonly listo = computed(
    () => this.validos() && this.motivoValido() && this.confirmado() && !this.enviando(),
  );

  private consulta: Subscription | null = null;

  constructor() {
    effect(() => {
      const id = this.idCaso();
      const valida = this.sesion.estado().tipo === 'valida';
      untracked(() => this.cargar(id, valida));
    });
  }

  protected abrir(): void {
    this.abierto.set(true);
    this.aviso.set(null);
  }

  protected cancelar(): void {
    this.abierto.set(false);
    this.valores.set({});
    this.motivo.set('');
    this.confirmado.set(false);
  }

  protected escribirValor(idPregunta: string, evento: Event): void {
    const v = (evento.target as HTMLInputElement).value;
    this.valores.update((x) => ({ ...x, [idPregunta]: v }));
  }

  protected escribirMotivo(evento: Event): void {
    this.motivo.set((evento.target as HTMLTextAreaElement).value);
  }

  protected confirmar(evento: Event): void {
    this.confirmado.set((evento.target as HTMLInputElement).checked);
  }

  protected valorInvalido(idPregunta: string): boolean {
    const v = this.valores()[idPregunta];
    return v !== undefined && v.trim() !== '' && !valorValido(v);
  }

  protected guardar(): void {
    const e = this.estado();
    const id = this.idCaso();
    if (!e || !id || !this.listo()) return;
    const v = this.valores();
    const lista = e.preguntasSinValor.map((p) => ({
      idPregunta: p.idPregunta,
      valorPregunta: Number(v[p.idPregunta].trim().replace(',', '.')),
    }));
    this.enviando.set(true);
    this.aviso.set(null);
    this.api
      .completar(id, this.motivo().trim(), lista)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.enviando.set(false);
          this.cancelar();
          this.estado.set(null);
          this.aviso.set({
            tipo: 'exito',
            texto: `Valores completados y registrados en la auditoría del caso (total ${r.totalPuntos} puntos). Ya puedes evaluar los intentos finalizados con «Evaluar» y después publicar la nota.`,
          });
        },
        error: (err: unknown) => {
          this.enviando.set(false);
          this.aviso.set({ tipo: 'error', texto: mensajeRecuperacion(err) });
        },
      });
  }

  private cargar(id: string | null, valida: boolean): void {
    this.consulta?.unsubscribe();
    this.estado.set(null);
    this.cancelar();
    this.aviso.set(null);
    if (!this.capacidades.recuperacionValores || !valida || !id) return;
    // Sin elegibilidad confirmada (404 sin interruptor, 403, 409, error) la acción no aparece.
    this.consulta = this.api
      .estado(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (e) => this.estado.set(e.elegible && e.preguntasSinValor.length > 0 ? e : null),
        error: () => this.estado.set(null),
      });
  }
}
