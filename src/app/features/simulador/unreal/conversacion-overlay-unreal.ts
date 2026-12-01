import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, output, signal,
  untracked, viewChild,
} from '@angular/core';
import { LibretaStore } from '../investigacion/libreta.store';
import { HospitalUnreal } from './hospital-unreal';

/**
 * DC-SIM-UX-01 · Conversación superpuesta al vídeo de Pixel Streaming (panel inferior semitransparente).
 * Es el mismo panel de FE-UX-09, movido sobre la escena: el personaje y el escenario siguen visibles y la cámara y las
 * animaciones las sigue ordenando `HospitalUnreal` (`camara.enfocar`, `npc.reproducirAnimacion`). Las teclas no llegan al
 * juego mientras la conversación está abierta: la página desactiva la entrada de Pixel Streaming con `hospital.ocupado()`
 * y el foco sale del visor. Al cerrar, `conversacionCerrada` devuelve el foco al visor para seguir caminando.
 */
@Component({
  selector: 'app-conversacion-overlay-unreal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hospital.enInterior() && hospital.modal()) {
      <section class="conversacion" [class.completada]="hospital.vista()?.terminado" aria-labelledby="conversacion-titulo"
        role="dialog" aria-modal="false" data-prueba="panel-conversacion" (keydown.escape)="cerrarConTeclado($event)">
        <header class="conversacion-cabecera">
          <div>
            <p class="lugar">Conversación en {{ hospital.edificioActivo()?.nombre }}</p>
            <h3 id="conversacion-titulo" tabindex="-1" #tituloConversacion>{{ hospital.npcActivo().nombre }}</h3>
          </div>
          <p class="estado-conversacion" data-prueba="estado-conversacion">{{ estadoConversacion() }}</p>
        </header>
        @if (hospital.conversacion() === 'abriendo') {
          <p class="espera" role="status">Preparando la conversación con {{ hospital.npcActivo().nombre }}…</p>
        }
        @if (hospital.conversacion() === 'error') {
          <p class="recuperacion">Cierra la conversación y vuelve a pulsar <kbd>E</kbd> junto al personaje. Tu progreso se conserva.</p>
        }
        @if (hospital.vista(); as vista) {
          <div class="dialogo" aria-live="polite" data-prueba="dialogo">
            @if (vista.dialogo; as dialogo) {
              <p class="hablante" data-prueba="hablante">{{ nombre(dialogo.personajeId) }}
                @if (cargo(dialogo.personajeId); as c) { <span class="cargo" data-prueba="cargo">· {{ c }}</span> }
              </p>
              <p class="texto">{{ dialogo.texto }}</p>
            }
            @if (vista.estado.transicion; as transicion) { <p class="texto">{{ transicion.texto }}</p> }
            @if (vista.terminado) { <p class="cierre">Conversación completada. Puedes consultar tus pistas o continuar explorando.</p> }
          </div>
          @if (pistasDeEstaConversacion().length) {
            <p class="pista-nueva" role="status" data-prueba="pista-nueva">Guardado en tu libreta: {{ titulosPistasNuevas() }}</p>
          }
          @if (vista.dialogo || vista.decisiones.length || vista.estado.transicion) {
            <fieldset class="opciones" [disabled]="!hospital.puedeDialogar()">
              <legend>{{ vista.decisiones.length ? '¿Qué quieres hacer?' : 'Continúa la conversación' }}</legend>
              @if (vista.dialogo) { <button type="button" class="principal" (click)="hospital.avanzarDialogo()">Siguiente diálogo</button> }
              @for (decision of vista.decisiones; track decision.id) {
                <button type="button" class="decision" (click)="hospital.elegir(decision.id)">{{ decision.texto }}</button>
              }
              @if (vista.estado.transicion) { <button type="button" class="principal" (click)="hospital.completarTransicion()">Continuar conversación</button> }
            </fieldset>
          }
        }
        <footer class="conversacion-pie">
          <button type="button" class="cerrar" [disabled]="hospital.conversacion() === 'abriendo' || hospital.conversacion() === 'cerrando'"
            (click)="hospital.cerrarConversacion()">Cerrar conversación</button>
          <p class="atajos"><kbd>Tab</kbd> recorre las opciones · <kbd>Esc</kbd> cierra la conversación</p>
        </footer>
      </section>
    }
  `,
  styles: `
    :host { position:absolute; inset:auto 0 0 0; z-index:3; display:flex; justify-content:center; pointer-events:none;
      padding:0 clamp(.5rem, 2vw, 1.25rem) clamp(.5rem, 2vw, 1.25rem); }
    .conversacion { pointer-events:auto; box-sizing:border-box; width:min(100%, 56rem); max-height:min(52%, 22rem); overflow:auto; color:#f4f7fb;
      background:linear-gradient(180deg, rgba(10, 24, 38, .72), rgba(10, 24, 38, .86)); border:1px solid rgba(190, 214, 240, .35);
      border-radius:.875rem; box-shadow:0 .75rem 2rem rgba(0, 0, 0, .35); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); }
    .conversacion.completada { border-color:rgba(124, 214, 164, .7); }
    :focus-visible { outline:3px solid #ffb35c; outline-offset:2px; }
    kbd { display:inline-grid; place-items:center; min-width:1.4rem; padding:0 .35rem; border:1px solid rgba(190, 214, 240, .5);
      border-bottom-width:2px; border-radius:.35rem; background:rgba(255, 255, 255, .08); font:inherit; font-size:.75rem; font-weight:700; }
    .conversacion-cabecera { display:flex; flex-wrap:wrap; align-items:flex-start; justify-content:space-between; gap:.25rem 1rem;
      padding:.625rem 1rem .25rem; }
    .lugar { margin:0; font-size:.75rem; letter-spacing:.04em; text-transform:uppercase; color:#b9cde2; }
    .conversacion-cabecera h3 { margin:.1rem 0 0; font-size:1.125rem; line-height:1.25; overflow-wrap:break-word; }
    .conversacion-cabecera h3:focus { outline:none; }
    .conversacion-cabecera h3:focus-visible { outline:3px solid #ffb35c; outline-offset:2px; }
    .estado-conversacion { margin:0; padding:.15rem .55rem; border:1px solid rgba(190, 214, 240, .5); border-radius:999px;
      font-size:.75rem; font-weight:700; white-space:nowrap; }
    .conversacion.completada .estado-conversacion { border-color:#7cd6a4; color:#9ee6bd; }
    .espera, .recuperacion, .dialogo, .pista-nueva, .opciones { margin:0; padding:.25rem 1rem 0; }
    .hablante { margin:0 0 .2rem; font-size:.875rem; font-weight:700; color:#ffb35c; }
    .cargo { font-weight:500; color:#d5e2ef; }
    .texto { margin:0 0 .35rem; font-size:clamp(1rem, 1.6vw, 1.1875rem); line-height:1.55; overflow-wrap:break-word; }
    .cierre { margin:.25rem 0 0; color:#9ee6bd; font-weight:600; }
    .pista-nueva { margin:.5rem 1rem 0; padding:.4rem .7rem; border-radius:.5rem; background:rgba(255, 196, 92, .18); color:#ffe3b0; }
    fieldset { border:0; }
    .opciones { display:flex; flex-wrap:wrap; gap:.5rem; }
    .opciones legend { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
    button { cursor:pointer; font:inherit; }
    .opciones button { min-height:2.5rem; padding:.5rem .9rem; border:1px solid rgba(190, 214, 240, .55); border-radius:.5rem;
      background:rgba(255, 255, 255, .08); color:#f4f7fb; text-align:left; }
    .opciones button.principal { background:#ff861b; border-color:#ff861b; color:#201000; font-weight:700; }
    .opciones button:hover:not(:disabled) { border-color:#ffb35c; }
    .opciones button.principal:hover:not(:disabled) { background:#ff9b36; }
    .opciones:disabled button { opacity:.55; cursor:default; }
    .conversacion-pie { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.5rem 1rem;
      padding:.5rem 1rem .625rem; }
    .conversacion-pie .cerrar { padding:.45rem .85rem; border:1px solid rgba(190, 214, 240, .55); border-radius:.5rem;
      background:transparent; color:#f4f7fb; }
    .atajos { margin:0; font-size:.75rem; color:#b9cde2; }
    @media (max-width: 640px) {
      :host { position:static; padding:0; }
      .conversacion { width:100%; max-height:none; border-radius:0 0 .75rem .75rem; }
      .opciones button { flex:1 1 100%; }
      .atajos { display:none; }
    }
  `,
})
export class ConversacionOverlayUnreal {
  readonly hospital = inject(HospitalUnreal);
  private readonly libreta = inject(LibretaStore);
  /** Al cerrar la conversación el foco vuelve al visor para seguir caminando (lo resuelve la página). */
  readonly conversacionCerrada = output<void>();
  private readonly tituloConversacion = viewChild<ElementRef<HTMLElement>>('tituloConversacion');
  private readonly injector = inject(Injector);
  /** Pistas que había en la libreta al abrir la conversación actual. */
  private readonly pistasAlAbrir = signal(0);
  readonly pistasDeEstaConversacion = computed(() => this.libreta.estado().pistas.slice(this.pistasAlAbrir()));
  readonly titulosPistasNuevas = computed(() => this.pistasDeEstaConversacion().map((p) => p.titulo).join(' · '));
  readonly estadoConversacion = computed(() => {
    switch (this.hospital.conversacion()) {
      case 'abriendo': return 'Preparando…';
      case 'cerrando': return 'Cerrando…';
      case 'error': return 'Sin confirmar';
      default: return this.hospital.vista()?.terminado ? 'Completada' : 'En curso';
    }
  });
  private anterior = this.hospital.conversacion();

  constructor() {
    effect(() => {
      const actual = this.hospital.conversacion();
      const previo = this.anterior;
      this.anterior = actual;
      // Los efectos se agrupan: pueden saltarse estados intermedios (p. ej. 'abriendo'), así que se reacciona al destino.
      if (previo === 'cerrada' && actual !== 'cerrada') this.pistasAlAbrir.set(untracked(() => this.libreta.estado().pistas.length));
      // Foco al personaje cuando la conversación queda lista: las teclas del juego ya están bloqueadas.
      if (actual === 'abierta' && previo !== 'abierta')
        afterNextRender(() => this.tituloConversacion()?.nativeElement.focus(), { injector: this.injector });
      if (actual === 'cerrada' && previo !== 'cerrada') untracked(() => this.conversacionCerrada.emit());
    });
  }

  cerrarConTeclado(evento: Event): void {
    if (this.hospital.libretaAbierta()) return; // la libreta gestiona su propio Esc
    evento.preventDefault();
    void this.hospital.cerrarConversacion();
  }

  nombre(id: string): string { return this.persona(id)?.nombre ?? id; }

  /** Cargo del funcionario: en los guiones del caso (M3) el estado inicial del personaje es su rol. */
  cargo(id: string): string { return this.persona(id)?.estado ?? ''; }

  private persona(id: string) { return this.hospital.vista()?.estado.personajes.find((p) => p.id === id); }
}
