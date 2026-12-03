import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { CasosSesionStore } from './casos-sesion.store';
import { PARAM_CASO, PARAM_SESION, uuidDeParametro } from './contexto-recorrido';

export type EtapaRecorrido = 'casos' | 'rubrica' | 'publicacion' | 'sesiones' | 'convocatorias';

interface PasoRecorrido {
  readonly titulo: string;
  readonly etapa: EtapaRecorrido;
  readonly ruta: string;
  readonly detalle: string;
}

/** Pantallas existentes (FE-53/FE-54) en el orden del recorrido docente. No se crean operaciones. */
export const PASOS_RECORRIDO: readonly PasoRecorrido[] = [
  {
    titulo: 'Caso y contenido',
    etapa: 'casos',
    ruta: '/dashboard/casos-academicos',
    detalle: 'Crear o consultar el caso y añadir escenarios, preguntas y opciones.',
  },
  {
    titulo: 'Rúbrica',
    etapa: 'rubrica',
    ruta: '/dashboard/rubricas',
    detalle: 'Configurar la rúbrica del caso en borrador.',
  },
  {
    titulo: 'Publicación',
    etapa: 'publicacion',
    ruta: '/dashboard/casos-academicos',
    detalle:
      'Solicitar la publicación desde el detalle del caso; el servidor valida los requisitos.',
  },
  {
    titulo: 'Sesión',
    etapa: 'sesiones',
    ruta: '/dashboard/sesiones',
    detalle: 'Programar una sesión con un caso publicado.',
  },
  {
    titulo: 'Convocatoria',
    etapa: 'convocatorias',
    ruta: '/dashboard/convocatorias',
    detalle: 'Convocar estudiantes a la sesión y consultar los convocados.',
  },
];

/**
 * FE-55. Orientación del recorrido docente entre pantallas existentes. Los enlaces solo
 * conservan identificadores (`?caso=`, `?sesion=`): cada pantalla los vuelve a consultar en el
 * servidor y su ruta mantiene el guard `requiereMapeoPersonalQa` (BLQ-53-01 sigue vigente).
 * No muestra nada sin sesión de personal válida.
 */
@Component({
  selector: 'app-recorrido-docente',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (sesionValida()) {
      <nav class="recorrido" aria-label="Recorrido docente">
        <p class="titulo">Recorrido académico</p>
        <ol>
          @for (paso of pasos; track paso.titulo) {
            <li>
              <a
                [routerLink]="paso.ruta"
                [queryParams]="parametros()"
                [attr.aria-current]="paso.etapa === etapa() ? 'step' : null"
                [title]="paso.detalle"
              >
                {{ paso.titulo }}
              </a>
            </li>
          }
        </ol>
        @if (caso(); as c) {
          <p class="contexto" data-prueba="contexto-recorrido">
            Caso: {{ c.titulo }} · {{ c.estado }}
          </p>
        }
      </nav>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    /* DC-UX-LIVING-MASTER-01 (V5): tokens Living; misma estructura y navegación. */
    .recorrido {
      margin: 0 0 var(--lx-espacio-4);
      padding: var(--lx-espacio-4) var(--lx-espacio-5);
      border: 1px solid #dfe7f1;
      border-radius: var(--lx-radio-tarjeta);
      background: var(--lx-color-blanco);
      box-shadow: var(--lx-sombra-1);
      color: var(--lx-texto-sobre-claro);
    }
    .titulo {
      margin: 0 0 var(--lx-espacio-2);
      color: var(--lx-texto-sobre-claro-suave);
      font-size: var(--lx-texto-xs);
      font-weight: var(--lx-peso-fuerte);
      letter-spacing: var(--lx-tracking-ceja);
      text-transform: uppercase;
    }
    ol {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    a {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      min-height: 2.75rem;
      padding-inline: 0.65rem;
      border-radius: var(--lx-radio-pildora);
      color: var(--lx-color-digital);
      font-weight: var(--lx-peso-semi);
    }
    a:hover {
      background: var(--lx-hover-velo-claro);
    }
    a:focus-visible {
      outline: var(--lx-foco-ancho) solid var(--lx-foco-claro);
      outline-offset: var(--lx-foco-separacion);
    }
    a[aria-current] {
      font-weight: var(--lx-peso-fuerte);
      background: var(--lx-color-institucional);
      color: var(--lx-color-blanco);
      box-shadow: inset 0 -2px 0 var(--lx-color-naranja);
    }
    .contexto {
      margin: var(--lx-espacio-2) 0 0;
      color: var(--lx-texto-sobre-claro-suave);
      font-size: var(--lx-texto-sm);
    }
    code {
      word-break: break-all;
    }
  `,
})
export class RecorridoDocente {
  readonly etapa = input.required<EtapaRecorrido>();

  private readonly sesion = inject(SesionPersonalM1);
  private readonly store = inject(CasosSesionStore);
  private readonly consulta = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });

  protected readonly pasos = PASOS_RECORRIDO;
  protected readonly sesionValida = computed(() => this.sesion.estado().tipo === 'valida');
  protected readonly idCaso = computed(() => uuidDeParametro(this.consulta().get(PARAM_CASO)));
  protected readonly idSesion = computed(() => uuidDeParametro(this.consulta().get(PARAM_SESION)));
  protected readonly caso = computed(() => {
    const id = this.idCaso();
    return id ? (this.store.casos().find((c) => c.idCaso.toLowerCase() === id) ?? null) : null;
  });
  /** Solo identificadores válidos; cualquier otro parámetro de la URL se descarta. */
  protected readonly parametros = computed(() => {
    const q: Record<string, string> = {};
    const caso = this.idCaso();
    const sesion = this.idSesion();
    if (caso) q[PARAM_CASO] = caso;
    if (sesion) q[PARAM_SESION] = sesion;
    return q;
  });
}
