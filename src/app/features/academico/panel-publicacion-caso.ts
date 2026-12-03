import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, Observable, of, switchMap, throwError } from 'rxjs';
import { aFalloAcademico, detalleTecnico, FalloAcademico, mensajeFallo } from './academico-http';
import {
  CasoContenido,
  CasoDocente,
  CasosM3Api,
  NarrativaDocente,
  Rubrica,
  Versionado,
} from './casos-m3.api';
import { CasosSesionStore } from './casos-sesion.store';
import { PARAM_CASO, ParametroRecorrido } from './contexto-recorrido';
import {
  coberturaValores,
  EtapaConstructor,
  MENSAJES_PUBLICACION,
  Requisito,
  requisitosPendientes,
} from './requisitos-publicacion';

type Aviso = { tipo: 'exito' | 'error' | 'info'; texto: string; detalle?: string } | null;

/** Narrativa leída: `null` si el servidor no ofrece el diseño 3D (404). */
type Narrativa = NarrativaDocente | null;

interface Lectura {
  readonly caso: Versionado<CasoDocente>;
  readonly contenido: CasoContenido;
  readonly rubrica: Rubrica | null;
  readonly narrativa: Narrativa;
}

/** 404 se traduce en «no existe»; cualquier otro fallo se propaga. */
function siExiste<T>(origen: Observable<T>): Observable<T | null> {
  return origen.pipe(
    catchError((e: unknown) =>
      aFalloAcademico(e).estado === 404 ? of(null) : throwError(() => e),
    ),
  );
}

/**
 * DC-CIERRE-DOCENTE-03 · Etapa «Publicación» del constructor docente.
 *
 * Lee de nuevo el caso, sus preguntas, la rúbrica y el guion 3D, y muestra los requisitos pendientes que exige M3
 * (`CasoValidation.assertPublishable`) antes de ofrecer la publicación. La publicación sigue siendo del servidor:
 * se envía con el ETag de esa misma lectura (`If-Match`), y si el caso cambió (412) se vuelve a leer sin reintentar.
 * Publicado el caso, se publica el guion 3D guardado (M3 solo lo admite con el caso publicado y antes de programar
 * una sesión), así el docente no tiene que conocer ese orden.
 */
@Component({
  selector: 'app-panel-publicacion-caso',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./panel-academico.css', './panel-academico-preguntas.css'],
  template: `
    <section class="panel" aria-labelledby="publicacion-titulo" data-prueba="panel-publicacion">
      <h2 id="publicacion-titulo">Publicación</h2>
      <p class="etiqueta-real">
        Revisa los requisitos y publica el caso. Una vez publicado ya se puede programar una sesión;
        el contenido evaluable queda bloqueado al programarla.
      </p>

      @if (aviso(); as a) {
        <p
          class="mensaje"
          [class.error]="a.tipo === 'error'"
          [class.exito]="a.tipo === 'exito'"
          [attr.role]="a.tipo === 'error' ? 'alert' : 'status'"
          data-prueba="aviso-publicacion"
        >
          {{ a.texto }}
          @if (a.detalle) {
            <small class="detalle-tecnico">Detalle técnico: {{ a.detalle }}</small>
          }
        </p>
      }
      @if (ocupado()) {
        <p role="status">Comprobando el caso en el servidor…</p>
      }

      @if (lectura(); as l) {
        <div class="fila">
          <h3>{{ l.caso.datos.titulo }}</h3>
          <p>
            Estado:
            <strong data-prueba="estado-caso">{{ textoEstado(l.caso.datos.estado) }}</strong>
          </p>
        </div>

        <ul class="lista-requisitos" data-prueba="requisitos">
          <li [attr.data-cumple]="true">Información general: título y tiempo estimado.</li>
          <li [attr.data-cumple]="totalPreguntas() > 0 && pendientesPreguntas().length === 0">
            Preguntas y respuestas: {{ totalPreguntas() }}
            {{ totalPreguntas() === 1 ? 'pregunta' : 'preguntas' }},
            {{
              pendientesPreguntas().length === 0 && totalPreguntas() > 0
                ? 'todas con una respuesta correcta'
                : 'con pendientes'
            }}.
          </li>
          <li
            [attr.data-cumple]="
              !!l.rubrica && l.rubrica.criterios.length > 0 && valores().conValor === valores().total
            "
          >
            Rúbrica:
            {{
              l.rubrica
                ? l.rubrica.criterios.length +
                  ' ' +
                  (l.rubrica.criterios.length === 1 ? 'criterio' : 'criterios') +
                  ', ' +
                  valores().conValor +
                  ' de ' +
                  valores().total +
                  ' preguntas con valor (necesario para evaluar)'
                : 'sin configurar'
            }}.
          </li>
          <li
            [attr.data-cumple]="!!l.narrativa?.publicado || !!l.narrativa?.borrador"
            data-opcional="true"
          >
            Ciudad 3D (opcional): {{ textoGuion() }}
          </li>
        </ul>

        @if (esBorrador()) {
          @if (pendientes().length > 0) {
            <div class="pendientes" data-prueba="pendientes" role="status">
              <p><strong>Antes de publicar falta:</strong></p>
              <ul>
                @for (r of pendientes(); track $index) {
                  <li>
                    {{ r.texto }}
                    <button type="button" class="enlace" (click)="irAEtapa.emit(r.etapa)">
                      Ir a {{ nombreEtapa[r.etapa] }}
                    </button>
                  </li>
                }
              </ul>
            </div>
          } @else {
            <p class="mensaje exito" data-prueba="listo-publicar">
              El caso cumple los requisitos de publicación.
            </p>
          }
        }

        <div class="acciones">
          @if (esBorrador()) {
            <button
              type="button"
              (click)="publicar()"
              [disabled]="ocupado() || pendientes().length > 0 || !l.caso.etag"
              data-prueba="publicar-caso"
            >
              Publicar caso
            </button>
          }
          @if (guionPendiente()) {
            <button
              type="button"
              (click)="publicarGuion()"
              [disabled]="ocupado()"
              data-prueba="publicar-guion"
            >
              Publicar guion 3D
            </button>
          }
          <button type="button" (click)="recargar()" [disabled]="ocupado()">
            Volver a comprobar
          </button>
          @if (l.caso.datos.estado === 'PUBLICADO') {
            <a
              class="boton"
              routerLink="/dashboard/sesiones"
              [queryParams]="{ caso: l.caso.datos.idCaso }"
              data-prueba="ir-sesiones"
              >Programar una sesión con este caso</a
            >
          }
        </div>
      } @else if (!ocupado() && !aviso()) {
        <p class="etiqueta-real">Elige o crea un caso en «Información general».</p>
      }
    </section>
  `,
})
export class PanelPublicacionCaso {
  private readonly api = inject(CasosM3Api);
  private readonly store = inject(CasosSesionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly paramCaso = new ParametroRecorrido(PARAM_CASO);

  /** Lleva al docente a la etapa donde se corrige un requisito. */
  readonly irAEtapa = output<EtapaConstructor>();

  protected readonly lectura = signal<Lectura | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly aviso = signal<Aviso>(null);

  protected readonly nombreEtapa: Readonly<Record<EtapaConstructor, string>> = {
    informacion: 'Información general',
    escenarios: 'Escenarios',
    personajes: 'Personajes',
    dialogos: 'Diálogos',
    preguntas: 'Preguntas y respuestas',
    rubrica: 'Rúbrica',
    'vista-previa': 'Vista previa',
    publicacion: 'Publicación',
  };

  protected readonly esBorrador = computed(() => this.lectura()?.caso.datos.estado === 'BORRADOR');
  protected readonly pendientes = computed<Requisito[]>(() => {
    const l = this.lectura();
    return l ? requisitosPendientes(l.contenido, l.rubrica) : [];
  });
  /** DC-CIERRE-AJUSTE-03: preguntas con valor en la rúbrica (M6 no evalúa sin él). */
  protected readonly valores = computed(() => {
    const l = this.lectura();
    return coberturaValores(l?.contenido ?? null, l?.rubrica ?? null);
  });
  protected readonly pendientesPreguntas = computed(() =>
    this.pendientes().filter((r) => r.etapa === 'preguntas'),
  );
  protected readonly totalPreguntas = computed(
    () => this.lectura()?.contenido.escenarios.flatMap((e) => e.preguntas).length ?? 0,
  );
  /** Guion guardado sin publicar en un caso ya publicado: M3 permite publicarlo hasta programar una sesión. */
  protected readonly guionPendiente = computed(() => {
    const l = this.lectura();
    return l?.caso.datos.estado === 'PUBLICADO' && !!l.narrativa?.borrador;
  });
  protected readonly textoGuion = computed(() => {
    const n = this.lectura()?.narrativa;
    if (n === null) return 'no disponible en este servidor.';
    if (!n) return '';
    if (n.borrador && n.publicado)
      return 'hay cambios guardados sin publicar; se publicarán con el caso.';
    if (n.borrador) return 'guardado; se publicará junto con el caso.';
    if (n.publicado) return 'publicado.';
    return 'sin diseño (el caso puede publicarse igualmente).';
  });

  constructor() {
    this.paramCaso
      .cambios()
      .pipe(takeUntilDestroyed())
      .subscribe((id) => this.cargar(id));
  }

  protected textoEstado(estado: string): string {
    return estado === 'BORRADOR'
      ? 'Borrador'
      : estado === 'PUBLICADO'
        ? 'Publicado'
        : estado === 'ARCHIVADO'
          ? 'Archivado'
          : estado;
  }

  protected recargar(): void {
    const id = this.lectura()?.caso.datos.idCaso;
    if (id) this.cargar(id);
  }

  protected publicar(): void {
    const l = this.lectura();
    if (!l || !l.caso.etag || this.ocupado() || this.pendientes().length > 0) return;
    const id = l.caso.datos.idCaso;
    const publicarGuion = !!l.narrativa?.borrador;
    this.ocupado.set(true);
    this.aviso.set(null);
    this.api
      .publicar(id, l.caso.etag)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (!publicarGuion) {
            this.cargar(id, {
              tipo: 'exito',
              texto: 'Caso publicado. Ya puedes programar una sesión con él.',
            });
            return;
          }
          this.api
            .publicarNarrativa(id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: () =>
                this.cargar(id, {
                  tipo: 'exito',
                  texto:
                    'Caso y guion 3D publicados. Ya puedes programar una sesión con este caso.',
                }),
              error: (e: unknown) => {
                const f = aFalloAcademico(e);
                this.cargar(id, {
                  tipo: 'info',
                  texto: `Caso publicado, pero el guion 3D no se publicó: ${this.mensaje(f)} Puedes intentarlo de nuevo antes de programar la sesión.`,
                  detalle: detalleTecnico(f),
                });
              },
            });
        },
        error: (e: unknown) => {
          const f = aFalloAcademico(e);
          // 412/428: la versión cambió. Se relee sin reintentar; el docente revisa y vuelve a publicar.
          if (f.estado === 412 || f.estado === 428) {
            this.cargar(id, { tipo: 'error', texto: this.mensaje(f), detalle: detalleTecnico(f) });
            return;
          }
          this.ocupado.set(false);
          this.aviso.set({ tipo: 'error', texto: this.mensaje(f), detalle: detalleTecnico(f) });
        },
      });
  }

  protected publicarGuion(): void {
    const id = this.lectura()?.caso.datos.idCaso;
    if (!id || this.ocupado()) return;
    this.ocupado.set(true);
    this.aviso.set(null);
    this.api
      .publicarNarrativa(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.cargar(id, { tipo: 'exito', texto: 'Guion 3D publicado.' }),
        error: (e: unknown) => {
          const f = aFalloAcademico(e);
          this.ocupado.set(false);
          this.aviso.set({ tipo: 'error', texto: this.mensaje(f), detalle: detalleTecnico(f) });
        },
      });
  }

  private cargar(id: string, avisoFinal: Aviso = null): void {
    this.ocupado.set(true);
    if (!avisoFinal) this.aviso.set(null);
    this.api
      .consultar(id)
      .pipe(
        switchMap((caso) =>
          forkJoin({
            contenido: this.api.contenido(id),
            rubrica: siExiste(this.api.rubrica(id)),
            narrativa: siExiste(this.api.narrativa(id)),
          }).pipe(
            // Datos y ETag del caso de la misma ronda de lectura que los requisitos mostrados.
            map((r): Lectura => ({
              caso,
              contenido: r.contenido.datos,
              rubrica: r.rubrica?.datos ?? null,
              narrativa: r.narrativa,
            })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (l) => {
          this.lectura.set(l);
          this.store.recordar(l.caso.datos);
          this.ocupado.set(false);
          this.aviso.set(avisoFinal);
        },
        error: (e: unknown) => {
          const f = aFalloAcademico(e);
          this.lectura.set(null);
          this.ocupado.set(false);
          this.aviso.set({
            tipo: 'error',
            texto: `No se pudo comprobar el caso. ${mensajeFallo(f)}`,
            detalle: detalleTecnico(f),
          });
        },
      });
  }

  private mensaje(f: FalloAcademico): string {
    return (f.codigo && MENSAJES_PUBLICACION[f.codigo]) || mensajeFallo(f);
  }
}
