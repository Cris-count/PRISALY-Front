import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { GuionM3 } from '../narrativa/adaptador-guion-m3';
import { RelojIntento } from '../../estudiante/reloj-intento';
import { TemporizadorIntento } from '../../estudiante/temporizador-intento';

/** Título que el portal envía cuando M5 todavía no entregó el contenido del caso (exploración, D-SIM-2). */
export const TITULO_GENERICO_CASO = 'Caso situacional';

export interface PersonajeExpediente {
  readonly nombre: string;
  readonly cargo: string;
  readonly ubicaciones: readonly string[];
}

/**
 * Información inicial del guion que el estudiante ya recibe en P1 (o el docente en la vista previa): escenarios con su
 * descripción y personajes con su cargo y dónde intervienen. No incluye diálogos, `informaciones` (lo que se descubre
 * al explorar) ni nada del cuestionario o la rúbrica.
 */
export function expedienteDelGuion(guion: GuionM3 | null): {
  readonly escenarios: readonly { readonly titulo: string; readonly descripcion: string }[];
  readonly personajes: readonly PersonajeExpediente[];
} {
  if (!guion) return { escenarios: [], personajes: [] };
  const titulo = new Map(guion.espacios.map((e) => [e.idEspacio, e.titulo]));
  return {
    escenarios: guion.espacios.map((e) => ({ titulo: e.titulo, descripcion: e.descripcion?.trim() ?? '' })),
    personajes: (guion.personajes ?? []).map((p) => ({
      nombre: p.nombre,
      cargo: p.rol?.trim() ?? '',
      ubicaciones: [
        ...new Set(
          (guion.intervenciones ?? [])
            .filter((i) => i.idPersonaje === p.idPersonaje)
            .map((i) => titulo.get(i.idEspacio) ?? i.idEspacio),
        ),
      ],
    })),
  };
}

/**
 * DC-SIM-UX-03-R1 (OBS-05) · Expediente del caso dentro del simulador. Se consulta sin desconectar MUNDO-24 (es una
 * sección del panel, no otra página). El planteamiento completo del caso (historia, desarrollo, contexto e
 * instrucciones de cada escenario) M5 solo lo entrega con el cuestionario (D-SIM-2): durante la investigación se dice
 * así, sin resumirlo ni inventarlo.
 */
@Component({
  selector: 'app-expediente-caso-unreal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TemporizadorIntento],
  template: `
    <article class="expediente" aria-label="Expediente del caso">
      <section>
        <h3>Caso</h3>
        <p class="titulo" data-prueba="expediente-titulo">{{ tituloVisible() }}</p>
        <p class="dato">Modalidad: {{ modo() }}</p>
        @if (academico() || vistaPrevia()) {
          <p class="nota" data-prueba="expediente-planteamiento">
            @if (academico()) {
              La historia, el desarrollo situacional y las instrucciones del caso se publican con el cuestionario: el
              servidor no los entrega durante la investigación.
            } @else {
              La vista previa muestra el guion guardado; la historia y las preguntas se revisan en el constructor de casos.
            }
          </p>
        }
      </section>

      @if (academico() && reloj.limite(); as limite) {
        <section data-prueba="expediente-intento">
          <h3>Tu intento</h3>
          <p class="dato">Límite para finalizar: {{ fecha(limite) }}</p>
          <app-temporizador-intento />
          <p class="dato">«Finalizar investigación» te lleva al cuestionario y no tiene retorno.</p>
        </section>
      }

      @if (datos().escenarios.length) {
        <section data-prueba="expediente-escenarios">
          <h3>Escenarios del caso</h3>
          @for (e of datos().escenarios; track $index) {
            <div class="ficha">
              <h4>{{ e.titulo }}</h4>
              @if (e.descripcion) { <p class="texto">{{ e.descripcion }}</p> }
            </div>
          }
        </section>
      }

      @if (datos().personajes.length) {
        <section data-prueba="expediente-personajes">
          <h3>Personajes</h3>
          @for (p of datos().personajes; track $index) {
            <div class="ficha">
              <h4>{{ p.nombre }}</h4>
              @if (p.cargo) { <p class="dato">Cargo: {{ p.cargo }}</p> }
              @if (p.ubicaciones.length) { <p class="dato">Dónde encontrarle: {{ p.ubicaciones.join(', ') }}</p> }
            </div>
          }
        </section>
      } @else if (cargando()) {
        <p class="nota" role="status">Cargando el guion del caso…</p>
      } @else if (academico() || vistaPrevia()) {
        <p class="nota">Los personajes y escenarios aparecen cuando el guion del caso está disponible.</p>
      } @else {
        <p class="nota">Recorrido de demostración: no hay un caso académico aplicado.</p>
      }
    </article>
  `,
  styles: `
    :host { display: block; }
    .expediente { display: grid; gap: 16px; }
    section { display: grid; gap: 6px; }
    h3 { margin: 0; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #344968; white-space: normal; }
    h4 { margin: 0; font-size: 0.9375rem; color: #172b4d; white-space: normal; }
    p { margin: 0; }
    .titulo { font-size: 1.0625rem; font-weight: 700; color: #172b4d; overflow-wrap: break-word; }
    .dato { font-size: 0.875rem; color: #172b4d; }
    .nota { font-size: 0.8125rem; color: #344968; }
    .texto { font-size: 0.875rem; line-height: 1.5; white-space: pre-line; overflow-wrap: break-word; }
    .ficha { display: grid; gap: 2px; padding: 8px 12px; border: 1px solid #dbe2ec; border-radius: 8px; background: #fff; }
  `,
})
export class ExpedienteCasoUnreal {
  readonly reloj = inject(RelojIntento);
  readonly guion = input<GuionM3 | null>(null);
  readonly titulo = input<string | null | undefined>(null);
  readonly modo = input('');
  readonly academico = input(false);
  readonly vistaPrevia = input(false);
  readonly cargando = input(false);
  readonly datos = computed(() => expedienteDelGuion(this.guion()));
  /** Mismo formato que el portal (es-CO, hora local del navegador). */
  fecha(d: Date): string {
    return d.toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
  }
  readonly tituloVisible = computed(() => {
    const t = this.titulo();
    if (t && t !== TITULO_GENERICO_CASO) return t;
    if (this.academico()) return 'Título del caso: se muestra con el cuestionario';
    return this.vistaPrevia() ? 'Caso guardado en el constructor de casos' : 'Sin caso académico: recorrido de demostración';
  });
}
