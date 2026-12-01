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
            <h3 id="conversacion-titulo" tabindex="-1" #tituloConversacion>{{ hospital.npcActivo().nombre }}</h3>
            <p class="lugar">
              @if (cargoActivo(); as c) { <span class="cargo" data-prueba="cargo">{{ c }}</span> · }
              {{ hospital.edificioActivo()?.nombre }}
            </p>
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
              <!-- Quién habla: visible solo si no es el funcionario de la cabecera (guiones con varios personajes). -->
              <p class="hablante" [class.oculto]="nombre(dialogo.personajeId) === hospital.npcActivo().nombre" data-prueba="hablante">{{ nombre(dialogo.personajeId) }}</p>
              <p class="texto">{{ dialogo.texto }}</p>
            }
            @if (vista.estado.transicion; as transicion) { <p class="texto">{{ transicion.texto }}</p> }
            @if (vista.terminado) { <p class="cierre">Conversación completada. Puedes consultar tus pistas o continuar explorando.</p> }
          </div>
          @if (pistasDeEstaConversacion().length) {
            <p class="pista-nueva" role="status" data-prueba="pista-nueva">Guardado en tu libreta: {{ titulosPistasNuevas() }}</p>
          }
        }
        <footer class="conversacion-pie">
          <p class="progreso" data-prueba="progreso">
            @if (hospital.vista()?.dialogo) { Conversación · {{ hospital.vista()!.estado.dialogo + 1 }} de {{ hospital.vista()!.totalDialogos }} }
            @else { <span class="atajos"><kbd>Tab</kbd> recorre las opciones · <kbd>Esc</kbd> cierra</span> }
          </p>
          <div class="botones">
            <button type="button" class="cerrar" [disabled]="hospital.conversacion() === 'abriendo' || hospital.conversacion() === 'cerrando'"
              (click)="hospital.cerrarConversacion()">Cerrar conversación</button>
            @if (hospital.vista(); as vista) {
              @if (vista.dialogo || vista.decisiones.length || vista.estado.transicion) {
                <fieldset class="opciones" [disabled]="!hospital.puedeDialogar()">
                  <legend>{{ vista.decisiones.length ? '¿Qué quieres hacer?' : 'Continúa la conversación' }}</legend>
                  @for (decision of vista.decisiones; track decision.id) {
                    <button type="button" class="decision" (click)="hospital.elegir(decision.id)">{{ decision.texto }}</button>
                  }
                  @if (vista.estado.transicion) { <button type="button" class="principal" (click)="hospital.completarTransicion()">Continuar conversación</button> }
                  @if (vista.dialogo) {
                    @if (vista.ultimaIntervencion) {
                      <button type="button" class="principal terminar" data-prueba="terminar-conversacion" (click)="terminar()">Terminar conversación</button>
                    } @else {
                      <button type="button" class="principal" (click)="hospital.avanzarDialogo()">Siguiente diálogo</button>
                    }
                  }
                </fieldset>
              }
            }
          </div>
        </footer>
      </section>
    }
  `,
  styles: `
    /*
     * DC-FE-SIM-UX-02 (UX-F5): la capa ocupa toda la escena sin recibir puntero; el panel se apoya abajo y no pasa del
     * 40 % de la altura del vídeo. Cabecera y botones quedan fijos y el texto largo se desplaza dentro (sin recortarlo).
     * En vídeos bajos (menos de ~24rem) el mínimo de 9.5rem mantiene visibles el nombre, una línea y los botones; si en
     * un caso extremo no caben (botones en dos filas), el panel se desplaza en lugar de recortarlos.
     */
    :host { position:absolute; inset:0; z-index:3; display:flex; align-items:flex-end; justify-content:center; pointer-events:none;
      padding:0 clamp(.5rem, 2.5vw, 1.5rem) clamp(.5rem, 2.5vw, 1.5rem); }
    .conversacion { pointer-events:auto; box-sizing:border-box; display:flex; flex-direction:column; width:min(100%, 56rem);
      max-height:max(40%, 9.5rem); min-height:0; overflow-y:auto;
      padding:clamp(.5rem, 1.2vw, .875rem) clamp(.75rem, 2vw, 1.25rem); color:#f4f7fb;
      background:rgb(5 38 80 / .9); border:1px solid rgb(190 214 240 / .28); border-left:.375rem solid #4aa3f0;
      border-radius:.75rem; box-shadow:0 .5rem 1.5rem rgb(0 0 0 / .35); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); }
    .conversacion-cabecera, .conversacion-pie, .espera, .recuperacion, .pista-nueva { flex:none; }
    .dialogo { flex:1 1 auto; min-height:1.5rem; overflow-y:auto; overscroll-behavior:contain; padding-right:.25rem;
      scrollbar-width:thin; scrollbar-color:rgb(190 214 240 / .5) transparent; }
    .conversacion.completada { border-left-color:#5fcf96; }
    :focus-visible { outline:3px solid #ffb35c; outline-offset:2px; }
    kbd { display:inline-grid; place-items:center; min-width:1.4rem; padding:0 .35rem; border:1px solid rgba(190, 214, 240, .5);
      border-bottom-width:2px; border-radius:.35rem; background:rgba(255, 255, 255, .08); font:inherit; font-size:.75rem; font-weight:700; }
    .conversacion-cabecera { display:flex; align-items:flex-start; justify-content:space-between; gap:.5rem 1rem; }
    .conversacion-cabecera > div { display:flex; flex-wrap:wrap; align-items:baseline; gap:0 .75rem; min-width:0; }
    .conversacion-cabecera h3 { margin:0; font-size:clamp(1.0625rem, 1.8vw, 1.375rem); line-height:1.2; color:#8cc8ff; white-space:normal; overflow-wrap:break-word; }
    .conversacion-cabecera h3:focus { outline:none; }
    .conversacion-cabecera h3:focus-visible { outline:3px solid #ffb35c; outline-offset:2px; }
    .lugar { margin:0; font-size:clamp(.75rem, 1.2vw, .875rem); color:#b7c9dc; }
    .estado-conversacion { margin:0; padding:.15rem .55rem; border:1px solid rgba(190, 214, 240, .45); border-radius:999px;
      font-size:.75rem; font-weight:700; white-space:nowrap; color:#cfdceb; }
    .conversacion.completada .estado-conversacion { border-color:#5fcf96; color:#9ee6bd; }
    .espera, .recuperacion, .dialogo, .pista-nueva { margin:.375rem 0 0; }
    .hablante { margin:0 0 .15rem; font-size:.875rem; font-weight:700; color:#ffb35c; }
    .hablante.oculto { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
    .texto { margin:0; font-size:clamp(.9375rem, 1.4vw, 1.1875rem); line-height:1.45; overflow-wrap:break-word; }
    .cierre { margin:.25rem 0 0; color:#9ee6bd; font-weight:600; }
    .pista-nueva { padding:.4rem .7rem; border-radius:.5rem; background:rgba(255, 196, 92, .18); color:#ffe3b0; }
    .conversacion-pie { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.375rem 1rem; margin-top:.5rem; }
    .progreso { margin:0; font-size:clamp(.8125rem, 1.4vw, .9375rem); color:#b7c9dc; }
    .atajos { font-size:.75rem; }
    .botones, .opciones { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:.5rem; }
    fieldset { margin:0; padding:0; border:0; }
    .opciones legend { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
    button { cursor:pointer; font:inherit; font-size:.9375rem; min-height:2.25rem; padding:.375rem .875rem; border-radius:.5rem; }
    .cerrar, .decision { border:1px solid rgba(190, 214, 240, .55); background:rgba(255, 255, 255, .06); color:#f4f7fb; text-align:left; }
    /* Acción principal con el naranja de acción de DESIGN.md (texto oscuro, contraste 7,9:1). */
    .principal { border:1px solid #ff861b; background:#ff861b; color:#201000; font-weight:700; }
    .principal:not(.terminar)::after { content:' →'; }
    .cerrar:hover:not(:disabled), .decision:hover:not(:disabled) { border-color:#6fb8ff; }
    .principal:hover:not(:disabled) { background:#ff9b36; }
    button { transition:background-color .2s ease, border-color .2s ease; }
    @media (prefers-reduced-motion: reduce) { button { transition:none; } }
    button:disabled, .opciones:disabled button { opacity:.55; cursor:default; }
    @media (max-width: 640px) {
      :host { position:static; padding:0; }
      .conversacion { width:100%; max-height:none; border-radius:0 0 .75rem .75rem; }
      .dialogo { max-height:40vh; }
      .botones, .opciones, .botones button { width:100%; }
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

  /**
   * DC-FE-SIM-UX-02: en la última intervención, «Terminar conversación» hace lo mismo que avanzar y después cerrar
   * (operaciones existentes de `HospitalUnreal`): el motor marca la conversación como completada y el cierre libera
   * la cámara y la entrada del juego. Si el mundo no confirma el cierre, el panel muestra el estado de error de siempre.
   */
  terminar(): void {
    if (!this.hospital.puedeDialogar() || !this.hospital.vista()?.ultimaIntervencion) return;
    this.hospital.avanzarDialogo();
    void this.hospital.cerrarConversacion();
  }

  cerrarConTeclado(evento: Event): void {
    if (this.hospital.libretaAbierta()) return; // la libreta gestiona su propio Esc
    evento.preventDefault();
    void this.hospital.cerrarConversacion();
  }

  nombre(id: string): string { return this.persona(id)?.nombre ?? id; }

  /** Cargo del funcionario: en los guiones del caso (M3) el estado inicial del personaje es su rol. */
  cargo(id: string): string { return this.persona(id)?.estado ?? ''; }

  /** Cargo del funcionario de la cabecera: el del hablante actual o, si no hay diálogo, el del primer personaje. */
  cargoActivo(): string {
    const vista = this.hospital.vista();
    const id = vista?.dialogo?.personajeId ?? vista?.estado.personajes[0]?.id;
    return id ? this.cargo(id) : '';
  }

  private persona(id: string) { return this.hospital.vista()?.estado.personajes.find((p) => p.id === id); }
}
