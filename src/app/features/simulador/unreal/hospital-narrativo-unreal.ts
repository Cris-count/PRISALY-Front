import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LibretaPanel } from '../investigacion/libreta-panel';
import { LibretaStore } from '../investigacion/libreta.store';
import { HospitalUnreal } from './hospital-unreal';

/**
 * Panel de los tres interiores: conserva el selector de la integración inicial.
 * DC-SIM-UX-01: la conversación se muestra sobre el vídeo (`ConversacionOverlayUnreal`, en la escena de la página);
 * aquí quedan el recorrido, la indicación del interior, las pistas y la libreta.
 */
@Component({
  selector: 'app-hospital-narrativo-unreal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LibretaPanel],
  template: `
    <section aria-labelledby="recorrido-titulo">
      <h2 id="recorrido-titulo">Tu investigación</h2>
      <button type="button" [disabled]="!hospital.puedeAbrirLibreta()" (click)="hospital.abrirLibreta()">Libreta ({{ libreta.estado().pistas.length }})</button>
      <p>Conversaciones terminadas: {{ hospital.conversacionesTerminadas() }} de {{ hospital.totalConversaciones() }}</p>
      @for (edificio of hospital.recorridoVisible(); track edificio.edificioId) {
        <article><h3>{{ edificio.nombre }}</h3><p>{{ edificio.visitado ? 'Interior visitado' : 'Interior por visitar' }}</p>
          @for (npc of edificio.npcs; track npc.espacialId) {
            <p>{{ npc.nombre }}: {{ npc.estado === 'completado' ? 'Conversación terminada' : npc.estado === 'en_curso' ? 'Conversación en curso' : 'Por conversar' }}</p>
          }
        </article>
      }
    </section>
    @if (hospital.error()) { <p role="alert">{{ hospital.error() }}</p> }
    @if (hospital.enInterior()) {
      <section class="interior" aria-labelledby="hospital-titulo">
        <h2 id="hospital-titulo">{{ hospital.edificioActivo()?.nombre }}</h2>
        @if (!hospital.modal()) { <p class="indicacion">{{ hospital.edificioActivo()?.indicaciones }}</p> }
      </section>
    }
    @if (hospital.vista() || libreta.estado().pistas.length || libreta.estado().notas.length) {
      <section aria-labelledby="pistas-hospital">
        <h2 id="pistas-hospital">Pistas de tu libreta ({{ libreta.estado().pistas.length }})</h2>
        @for (pista of libreta.estado().pistas; track pista.id) {
          <article><h3>{{ pista.titulo }}</h3><p>{{ pista.descripcion }}</p><p>Origen: {{ pista.origen.lugar }}</p></article>
        } @empty { <p>Todavía no has obtenido pistas.</p> }
        <p>El progreso se conserva al salir y reingresar mientras sigas en esta página. Se pierde al recargar la página.</p>
      </section>
    }
    @if (hospital.libretaAbierta()) { <app-libreta-panel (cerrar)="hospital.cerrarLibreta()" /> }
  `,
  styles: `
    :host { display:block; color:#172b4d; }
    section { margin-block:1rem; padding:1rem; border:1px solid #c7d5e8; border-radius:.75rem; background:#fff; }
    button { margin:.3rem; padding:.65rem; cursor:pointer; }
    fieldset { border:0; padding:0; } article { border:1px solid #dbe2ec; border-radius:.5rem; padding:.75rem 1rem; margin-block:.5rem; }
    :focus-visible { outline:3px solid #b45309; outline-offset:3px; }
    kbd { display:inline-grid; place-items:center; min-width:1.5rem; padding:0 .375rem; border:1px solid #c7d5e8;
      border-bottom-width:2px; border-radius:.375rem; background:#fff; font:inherit; font-size:.8125rem; font-weight:700; }
    .interior { padding:0; border:0; background:transparent; }
    .interior > h2 { margin:0; font-size:1.375rem; }
    .indicacion { margin:.25rem 0 0; color:#344968; max-width:65ch; }
  `,
})
export class HospitalNarrativoUnreal {
  readonly hospital = inject(HospitalUnreal);
  readonly libreta = inject(LibretaStore);
}
