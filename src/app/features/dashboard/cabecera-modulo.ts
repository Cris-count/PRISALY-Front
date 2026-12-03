import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * DC-UX-LIVING-MASTER-01 (V5–V6) · Cabecera Living común de las páginas de módulo del espacio docente operativo.
 * Sin estilos propios: usa el patrón global `.lx-modulo-cabecera` (styles/living/modulos.css). Al ser un componente
 * aparte, las reglas por elemento de las páginas que la usan (p, h1…) no la alcanzan.
 */
@Component({
  selector: 'app-cabecera-modulo',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'lx-modulo-cabecera lx-superficie-institucional' },
  template: `
    <div>
      <a class="regreso" routerLink="/dashboard">← Inicio</a>
      <p class="lx-modulo-ceja">{{ ceja() }}</p>
      <h1>{{ titulo() }}</h1>
      @if (descripcion()) {
        <p>{{ descripcion() }}</p>
      }
    </div>
    @if (icono()) {
      <span class="icono-modulo" aria-hidden="true"
        ><svg viewBox="0 0 24 24" focusable="false"><path [attr.d]="icono()" /></svg
      ></span>
    }
  `,
})
export class CabeceraModulo {
  readonly ceja = input('Espacio docente');
  readonly titulo = input.required<string>();
  readonly descripcion = input<string | null>(null);
  readonly icono = input<string | null>(null);
}
