import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type TipoAviso = 'info' | 'advertencia' | 'error' | 'exito';

const ICONO: Readonly<Record<TipoAviso, string>> = {
  info: 'i',
  advertencia: '!',
  error: '!',
  exito: '✓',
};

/**
 * Mensaje destacado y accesible. Los errores se anuncian de inmediato.
 * DC-UX-LIVING-02 (V2): usa la biblioteca `lx-aviso`; el estado no depende solo del color (icono y
 * título). `detalle` conserva el dato técnico para diagnóstico, plegado y en segundo plano.
 */
@Component({
  selector: 'app-aviso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div [class]="'aviso lx-aviso lx-aviso--' + tipo()" [attr.role]="rol()">
      <span class="lx-aviso__icono" aria-hidden="true"
        ><span>{{ icono() }}</span></span
      >
      <div class="lx-aviso__cuerpo">
        @if (titulo()) {
          <strong class="aviso__titulo lx-aviso__titulo">{{ titulo() }}</strong>
        }
        <div class="lx-aviso__contenido"><ng-content /></div>
        @if (detalle()) {
          <details class="lx-detalle-tecnico">
            <summary>Detalle técnico</summary>
            {{ detalle() }}
          </details>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class Aviso {
  readonly tipo = input<TipoAviso>('info');
  readonly titulo = input<string>('');
  readonly detalle = input<string>('');
  protected readonly rol = computed(() => (this.tipo() === 'error' ? 'alert' : 'status'));
  protected readonly icono = computed(() => ICONO[this.tipo()]);
}
