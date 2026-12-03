import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TemporizadorIntento } from '../../estudiante/temporizador-intento';

export type HerramientaInmersiva = 'recorrido' | 'caso' | 'ayuda';

/**
 * DC-SIM-UX-03-R1 (OBS-04.1, OBS-04.3, OBS-04.6) · Capa de herramientas del modo inmersivo, encima del vídeo de MUNDO-24.
 * No recibe puntero salvo en sus propios botones, así que el clic, W A S D y E siguen llegando al visor. Solo muestra
 * datos que ya tiene la página (ubicación confirmada, estado de conexión, contador real, reloj del intento) y llama a
 * operaciones existentes; no crea otro reproductor ni otra conexión.
 */
@Component({
  selector: 'app-hud-inmersivo-unreal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TemporizadorIntento],
  template: `
    <div class="sup-izq bloque">
      <p class="marca">PRISALY · MUNDO-24</p>
      <p>Ubicación: {{ ubicacion() }}</p>
      <p class="tenue">{{ conexion() }} · Conversaciones {{ conversaciones() }}</p>
    </div>
    @if (academico()) {
      <div class="sup-centro"><app-temporizador-intento [oscuro]="true" class="oscuro-contexto" /></div>
    }
    <button type="button" class="sup-der" (click)="salir.emit()" data-prueba="salir-pantalla-completa">Salir de pantalla completa</button>
    <nav class="herramientas" aria-label="Herramientas de investigación">
      <button type="button" [attr.aria-pressed]="activa() === 'caso'" (click)="herramienta.emit('caso')">Caso</button>
      <button type="button" [attr.aria-pressed]="activa() === 'recorrido'" (click)="herramienta.emit('recorrido')">Recorrido</button>
      <button type="button" [disabled]="!libretaDisponible()" (click)="libreta.emit()">Libreta</button>
      <button type="button" [attr.aria-pressed]="activa() === 'ayuda'" (click)="herramienta.emit('ayuda')">Ayuda</button>
    </nav>
    @if (!conversacion()) {
      <p class="controles bloque">W A S D · Caminar &nbsp; E · Interactuar &nbsp; R · Vista general &nbsp; Esc · Sale de pantalla completa</p>
    }
    @if (puedeFinalizar() && !conversacion()) {
      <button type="button" class="finalizar" (click)="finalizar.emit()" data-prueba="hud-finalizar">Finalizar investigación</button>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; z-index: 5; pointer-events: none; color: #fff; font-size: 0.875rem; }
    p { margin: 0; }
    .bloque, button { pointer-events: auto; border-radius: 10px; background: rgb(6 22 43 / 0.86); border: 1px solid rgb(255 255 255 / 0.18); }
    .bloque { padding: 8px 14px; }
    .sup-izq { position: absolute; top: 16px; left: 16px; max-width: 30%; }
    .marca { font-weight: 800; letter-spacing: 0.04em; }
    .tenue { opacity: 0.8; font-size: 0.8125rem; }
    .sup-centro { position: absolute; top: 16px; left: 50%; transform: translateX(-50%); pointer-events: auto; }
    button { color: #fff; font: inherit; font-weight: 600; min-height: 2.5rem; padding: 6px 16px; cursor: pointer; }
    button:hover:not(:disabled) { background: #0b315e; }
    button:disabled { opacity: 0.55; cursor: default; }
    button:focus-visible { outline: 3px solid #ffad35; outline-offset: 2px; }
    button[aria-pressed='true'] { border-color: #ffad35; }
    .sup-der { position: absolute; top: 16px; right: 16px; }
    .herramientas { position: absolute; top: 72px; right: 16px; display: grid; gap: 8px; width: 9rem; }
    .controles { position: absolute; left: 16px; bottom: 16px; font-size: 0.8125rem; }
    .finalizar { position: absolute; right: 16px; bottom: 16px; background: #ffa126; border-color: #ffa126; color: #201000; font-weight: 700; }
    .finalizar:hover:not(:disabled) { background: #ffb24d; }
    @media (max-width: 800px) { .controles { display: none; } .sup-izq { max-width: 45%; } }
  `,
})
export class HudInmersivoUnreal {
  readonly ubicacion = input('');
  readonly conexion = input('');
  readonly conversaciones = input('');
  readonly academico = input(false);
  readonly puedeFinalizar = input(false);
  readonly libretaDisponible = input(false);
  /** Con una conversación abierta, la parte inferior queda para el panel del diálogo. */
  readonly conversacion = input(false);
  readonly activa = input<HerramientaInmersiva | null>(null);
  readonly salir = output<void>();
  readonly herramienta = output<HerramientaInmersiva>();
  readonly libreta = output<void>();
  readonly finalizar = output<void>();
}
