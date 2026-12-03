import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RelojIntento } from './reloj-intento';

/**
 * DC-SIM-UX-03-R1 · Tiempo restante del intento (OBS-03.2) y su aviso (OBS-04.5), del reloj compartido `RelojIntento`.
 * Sin intento registrado no se muestra nada: nunca se inventa una cuenta.
 */
@Component({
  selector: 'app-temporizador-intento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (reloj.texto(); as texto) {
      <div
        class="reloj"
        [class.oscuro]="oscuro()"
        [class.urgente]="reloj.aviso() !== null"
        data-prueba="temporizador"
      >
        <span class="etiqueta">{{
          reloj.vencido() ? 'Tiempo del intento' : 'Tiempo restante'
        }}</span>
        <strong
          class="valor"
          [attr.aria-label]="reloj.vencido() ? 'Tiempo agotado' : 'Tiempo restante ' + texto"
          >{{ reloj.vencido() ? 'Agotado' : texto }}</strong
        >
      </div>
      <p class="aviso" role="status" aria-live="polite" data-prueba="aviso-tiempo">
        {{ reloj.aviso() }}
      </p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 4px;
      justify-items: start;
    }
    .reloj {
      display: grid;
      gap: 0;
      padding: 6px 14px;
      border: 1px solid #dfe7f1;
      border-radius: 12px;
      background: #fff;
      color: #0f2440;
      box-shadow: 0 1px 2px rgb(6 22 43 / 0.06);
    }
    .reloj.oscuro {
      border-color: rgb(255 255 255 / 0.3);
      background: rgb(6 22 43 / 0.88);
      color: #fff;
    }
    .etiqueta {
      font-size: 0.6875rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      opacity: 0.8;
    }
    .valor {
      font-size: 1.25rem;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
    }
    .reloj.urgente {
      border-color: #ffa126;
      box-shadow: inset 4px 0 0 #ffa126;
    }
    .aviso {
      margin: 0;
      font-size: 0.8125rem;
      font-weight: 600;
      color: #8a3d00;
    }
    .aviso:empty {
      display: none;
    }
    :host-context(.oscuro-contexto) .aviso {
      color: #ffd2a8;
    }
  `,
})
export class TemporizadorIntento {
  readonly reloj = inject(RelojIntento);
  /** Fondo oscuro (cabecera institucional o modo inmersivo). */
  readonly oscuro = input(false);
}
