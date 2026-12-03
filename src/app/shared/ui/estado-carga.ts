import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Indicador de carga anunciado a lectores de pantalla (DC-UX-LIVING-02: biblioteca `lx-carga`). */
@Component({
  selector: 'app-estado-carga',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="carga lx-carga" role="status" aria-live="polite">
      <span class="lx-carga__indicador" aria-hidden="true"></span>
      <span>{{ mensaje() }}</span>
    </div>
  `,
})
export class EstadoCarga {
  readonly mensaje = input('Cargando…');
}
