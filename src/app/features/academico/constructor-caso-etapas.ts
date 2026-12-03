import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, Observable, of, throwError } from 'rxjs';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import type { GuionM3 } from '../simulador/narrativa/adaptador-guion-m3';
import { seleccionDesdeGuion } from '../simulador/unreal/caso-visual';
import { aFalloAcademico } from './academico-http';
import { CasoContenido, CasosM3Api, NarrativaDocente, Rubrica } from './casos-m3.api';
import { CasosSesionStore } from './casos-sesion.store';
import { ConstructorCasoVisual, VistaConstructorVisual } from './constructor-caso-visual';
import { PARAM_CASO, ParametroRecorrido } from './contexto-recorrido';
import { PanelCasosM3 } from './panel-casos-m3';
import { PanelContenidoM3 } from './panel-contenido-m3';
import { PanelPublicacionCaso } from './panel-publicacion-caso';
import { PanelRubricaM3 } from './panel-rubrica-m3';
import {
  coberturaValores,
  EtapaConstructor,
  estadoPregunta,
  requisitosPendientes,
} from './requisitos-publicacion';

type EstadoEtapa = 'completa' | 'pendiente' | 'opcional' | 'bloqueada';

interface Etapa {
  readonly clave: EtapaConstructor;
  readonly titulo: string;
  readonly estado: EstadoEtapa;
  readonly detalle: string;
}

/** Resumen leído del servidor para el progreso; `narrativa: null` = diseño 3D no disponible (404). */
interface Resumen {
  readonly idCaso: string;
  readonly contenido: CasoContenido;
  readonly rubrica: Rubrica | null;
  readonly narrativa: NarrativaDocente | null;
}

const ORDEN: readonly EtapaConstructor[] = [
  'informacion',
  'escenarios',
  'personajes',
  'dialogos',
  'preguntas',
  'rubrica',
  'vista-previa',
  'publicacion',
];

const TITULOS: Readonly<Record<EtapaConstructor, string>> = {
  informacion: 'Información general',
  escenarios: 'Escenarios',
  personajes: 'Personajes',
  dialogos: 'Diálogos',
  preguntas: 'Preguntas y respuestas',
  rubrica: 'Rúbrica',
  'vista-previa': 'Vista previa',
  publicacion: 'Publicación',
};

const TEXTO_ESTADO: Readonly<Record<EstadoEtapa, string>> = {
  completa: 'Completa',
  pendiente: 'Pendiente',
  opcional: 'Opcional',
  bloqueada: 'Elige un caso',
};

const VISTAS: Partial<Record<EtapaConstructor, VistaConstructorVisual>> = {
  escenarios: 'escenarios',
  personajes: 'personajes',
  dialogos: 'dialogos',
  'vista-previa': 'vista-previa',
};

/**
 * DC-CIERRE-DOCENTE-03 · Constructor del caso por etapas. No es un constructor nuevo: organiza los paneles existentes
 * (casos, diseño 3D, contenido, rúbrica) y añade la etapa de publicación con los requisitos pendientes.
 *
 * - El caso activo se comparte por `?caso=` como en el resto del recorrido: cada etapa lo vuelve a leer del servidor.
 * - El diseño 3D (escenarios, personajes, diálogos y vista previa) es una sola instancia que se mantiene montada, para
 *   no perder lo escrito al cambiar de etapa; las demás etapas se recrean y releen el servidor al abrirse.
 * - El progreso es orientativo y se calcula con datos leídos del servidor; quien decide la publicación es M3.
 */
@Component({
  selector: 'app-constructor-caso-etapas',
  imports: [
    PanelCasosM3,
    PanelContenidoM3,
    PanelRubricaM3,
    PanelPublicacionCaso,
    ConstructorCasoVisual,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './constructor-caso-etapas.css',
  template: `
    @if (sesionValida()) {
      <nav
        class="etapas-constructor"
        aria-label="Etapas del constructor del caso"
        data-prueba="etapas-constructor"
      >
        <div class="progreso">
          <p class="progreso-texto" data-prueba="progreso">
            @if (idCaso()) {
              <strong>{{ completas() }} de {{ etapas().length }}</strong> etapas completas
              @if (pendientesPublicacion() > 0) {
                ·
                <span data-prueba="pendientes-publicacion"
                  >{{ pendientesPublicacion() }}
                  {{
                    pendientesPublicacion() === 1 ? 'requisito pendiente' : 'requisitos pendientes'
                  }}
                  para publicar</span
                >
              }
            } @else {
              Crea un caso o elige uno de tus casos para empezar.
            }
          </p>
          <div class="barra" aria-hidden="true">
            <span [style.width.%]="(completas() / etapas().length) * 100"></span>
          </div>
        </div>
        <ol>
          @for (e of etapas(); track e.clave; let i = $index) {
            <li>
              <button
                type="button"
                class="etapa"
                [attr.data-estado]="e.estado"
                [attr.aria-current]="e.clave === etapa() ? 'step' : null"
                [disabled]="e.estado === 'bloqueada'"
                (click)="ir(e.clave)"
                [attr.data-prueba]="'etapa-' + e.clave"
              >
                <span class="numero" aria-hidden="true">{{
                  e.estado === 'completa' ? '✓' : i + 1
                }}</span>
                <span class="texto">
                  <strong>{{ e.titulo }}</strong>
                  <small>{{ textoEstado[e.estado] }}{{ e.detalle ? ' · ' + e.detalle : '' }}</small>
                </span>
              </button>
            </li>
          }
        </ol>
      </nav>

      @if (cambiosSinGuardar3d() && !esVisual()) {
        <p class="mensaje aviso-3d" role="status" data-prueba="cambios-3d">
          Tienes cambios sin guardar en el diseño 3D. Vuelve a «{{ titulos[ultimaVisual()] }}» y
          pulsa «Guardar en el caso».
        </p>
      }

      <div class="contenido-etapa" data-prueba="contenido-etapa">
        @switch (etapa()) {
          @case ('informacion') {
            <app-panel-casos-m3 [enConstructor]="true" />
          }
          @case ('preguntas') {
            <app-panel-contenido-m3
              [enConstructor]="true"
              (contenidoLeido)="actualizarContenido($event)"
            />
          }
          @case ('rubrica') {
            <app-panel-rubrica-m3 [enConstructor]="true" />
          }
          @case ('publicacion') {
            <app-panel-publicacion-caso (irAEtapa)="ir($event)" />
          }
        }
        @if (idCaso(); as id) {
          <app-constructor-caso-visual
            [idCaso]="id"
            [vista]="vistaVisual()"
            [style.display]="esVisual() ? null : 'none'"
          />
        }
      </div>

      <div class="navegacion-etapas">
        @if (anterior(); as a) {
          <button
            type="button"
            class="lx-boton lx-boton--secundario"
            (click)="ir(a)"
            data-prueba="etapa-anterior"
          >
            ← {{ titulos[a] }}
          </button>
        }
        @if (siguiente(); as s) {
          <button
            type="button"
            class="lx-boton principal"
            (click)="ir(s)"
            [disabled]="!idCaso()"
            data-prueba="etapa-siguiente"
          >
            {{ titulos[s] }} →
          </button>
        }
      </div>
    }
  `,
})
export class ConstructorCasoEtapas {
  private readonly api = inject(CasosM3Api);
  private readonly sesion = inject(SesionPersonalM1);
  private readonly store = inject(CasosSesionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly paramCaso = new ParametroRecorrido(PARAM_CASO);
  private readonly visual = viewChild(ConstructorCasoVisual);

  protected readonly titulos = TITULOS;
  protected readonly textoEstado = TEXTO_ESTADO;
  protected readonly sesionValida = computed(() => this.sesion.estado().tipo === 'valida');
  protected readonly etapa = signal<EtapaConstructor>('informacion');
  protected readonly idCaso = signal<string | null>(null);
  protected readonly resumen = signal<Resumen | null>(null);
  /** Última etapa del diseño 3D visitada (para el aviso de cambios sin guardar). */
  protected readonly ultimaVisual = signal<EtapaConstructor>('escenarios');

  protected readonly esVisual = computed(() => VISTAS[this.etapa()] !== undefined);
  protected readonly vistaVisual = computed<VistaConstructorVisual>(
    () => VISTAS[this.etapa()] ?? VISTAS[this.ultimaVisual()] ?? 'escenarios',
  );
  protected readonly cambiosSinGuardar3d = computed(
    () => this.visual()?.cambiosPendientes() ?? false,
  );

  private readonly estadoCaso = computed(() => {
    const id = this.idCaso();
    return id
      ? (this.store.casos().find((c) => c.idCaso.toLowerCase() === id)?.estado ?? null)
      : null;
  });

  protected readonly etapas = computed<Etapa[]>(() => {
    const id = this.idCaso();
    const r = this.resumen();
    if (!id) {
      return ORDEN.map((clave) => ({
        clave,
        titulo: TITULOS[clave],
        estado: clave === 'informacion' ? 'pendiente' : 'bloqueada',
        detalle: '',
      }));
    }
    const datos = r && r.idCaso === id ? r : null;
    const preguntas = datos?.contenido.escenarios.flatMap((e) => e.preguntas) ?? [];
    const listas = preguntas.filter((p) => estadoPregunta(p) === 'lista').length;
    const criterios = datos?.rubrica?.criterios.length ?? 0;
    const valores = coberturaValores(datos?.contenido ?? null, datos?.rubrica ?? null);
    const guion = datos?.narrativa ? (datos.narrativa.borrador ?? datos.narrativa.publicado) : null;
    const sel = guion ? seleccionDesdeGuion(guion.definicion as unknown as GuionM3) : null;
    const sin3d = !!datos && datos.narrativa === null;
    const nE = sel?.edificios.length ?? 0;
    const nP = sel?.personajes.length ?? 0;
    const conDialogo = sel?.personajes.filter((p) => p.dialogo.trim()).length ?? 0;
    const publicado = this.estadoCaso() === 'PUBLICADO' || datos?.contenido.estado === 'PUBLICADO';
    // El diseño 3D no es requisito de publicación en M3: sin datos se marca como opcional, no como pendiente.
    const opcional3d = (ok: boolean): EstadoEtapa => (ok ? 'completa' : 'opcional');
    return [
      {
        clave: 'informacion',
        titulo: TITULOS.informacion,
        estado: 'completa',
        detalle: 'caso creado',
      },
      {
        clave: 'escenarios',
        titulo: TITULOS.escenarios,
        estado: opcional3d(nE > 0),
        detalle: sin3d ? 'no disponible' : `${nE} ${nE === 1 ? 'edificio' : 'edificios'}`,
      },
      {
        clave: 'personajes',
        titulo: TITULOS.personajes,
        estado: opcional3d(nP > 0),
        detalle: sin3d ? 'no disponible' : `${nP} ${nP === 1 ? 'personaje' : 'personajes'}`,
      },
      {
        clave: 'dialogos',
        titulo: TITULOS.dialogos,
        estado: opcional3d(nP > 0 && conDialogo === nP),
        detalle: sin3d ? 'no disponible' : `${conDialogo} de ${nP}`,
      },
      {
        clave: 'preguntas',
        titulo: TITULOS.preguntas,
        estado: preguntas.length > 0 && listas === preguntas.length ? 'completa' : 'pendiente',
        detalle: datos ? `${listas} de ${preguntas.length} listas` : '',
      },
      {
        clave: 'rubrica',
        titulo: TITULOS.rubrica,
        // DC-CIERRE-AJUSTE-03: sin valor en cada pregunta M6 no puede evaluar (PESOS_INCOMPLETOS).
        estado: criterios > 0 && valores.conValor === valores.total ? 'completa' : 'pendiente',
        detalle: datos
          ? `${criterios} ${criterios === 1 ? 'criterio' : 'criterios'} · ${valores.conValor} de ${valores.total} preguntas con valor`
          : '',
      },
      {
        clave: 'vista-previa',
        titulo: TITULOS['vista-previa'],
        estado: opcional3d(!!guion),
        detalle: sin3d ? 'no disponible' : guion ? 'disponible' : 'requiere guardar el diseño',
      },
      {
        clave: 'publicacion',
        titulo: TITULOS.publicacion,
        estado: publicado ? 'completa' : 'pendiente',
        detalle: publicado ? 'publicado' : 'borrador',
      },
    ];
  });

  protected readonly completas = computed(
    () => this.etapas().filter((e) => e.estado === 'completa').length,
  );
  protected readonly pendientesPublicacion = computed(() => {
    const r = this.resumen();
    if (!r || r.idCaso !== this.idCaso() || r.contenido.estado !== 'BORRADOR') return 0;
    return requisitosPendientes(r.contenido, r.rubrica).length;
  });
  protected readonly anterior = computed(() => ORDEN[ORDEN.indexOf(this.etapa()) - 1] ?? null);
  protected readonly siguiente = computed(() => ORDEN[ORDEN.indexOf(this.etapa()) + 1] ?? null);

  constructor() {
    this.paramCaso
      .cambios()
      .pipe(takeUntilDestroyed())
      .subscribe((id) => {
        if (this.idCaso() !== id) this.resumen.set(null);
        this.idCaso.set(id);
        this.leerResumen();
      });
    this.paramCaso
      .invalidaciones()
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.idCaso.set(null);
        this.resumen.set(null);
        this.etapa.set('informacion');
      });
    // Al cambiar de etapa se actualiza el progreso con lo que guardó la etapa anterior.
    effect(() => {
      this.etapa();
      untracked(() => this.leerResumen());
    });
  }

  protected ir(etapa: EtapaConstructor): void {
    if (etapa !== 'informacion' && !this.idCaso()) return;
    if (VISTAS[etapa]) this.ultimaVisual.set(etapa);
    this.etapa.set(etapa);
  }

  /**
   * DC-CIERRE-AJUSTE-02: el panel de preguntas acaba de leer el contenido del servidor; el progreso superior usa
   * esa misma lectura (antes solo se actualizaba al cambiar de etapa y podía contradecir a las tarjetas).
   */
  protected actualizarContenido(contenido: CasoContenido): void {
    const r = this.resumen();
    if (!r || r.idCaso !== this.idCaso() || contenido.idCaso.toLowerCase() !== r.idCaso.toLowerCase())
      return;
    this.resumen.set({ ...r, contenido });
  }

  private leerResumen(): void {
    const id = this.idCaso();
    if (!id) return;
    const siExiste = <T>(o: Observable<T>) =>
      o.pipe(
        catchError((e: unknown) =>
          aFalloAcademico(e).estado === 404 ? of(null) : throwError(() => e),
        ),
      );
    forkJoin({
      contenido: this.api.contenido(id),
      rubrica: siExiste(this.api.rubrica(id)),
      narrativa: siExiste(this.api.narrativa(id)),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          if (this.idCaso() !== id) return;
          this.resumen.set({
            idCaso: id,
            contenido: r.contenido.datos,
            rubrica: r.rubrica?.datos ?? null,
            narrativa: r.narrativa,
          });
        },
        // El progreso es orientativo: si no se puede leer, cada etapa muestra su propio error.
        error: () => undefined,
      });
  }
}
