import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * DC-FE-SIM-UX-02 · sección «Ayuda» del panel de investigación: los controles de MUNDO-24 que antes iban bajo el
 * visor, agrupados. Solo texto: no envía órdenes ni recibe foco.
 */
@Component({
  selector: 'app-ayuda-controles-unreal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="controles" aria-label="Controles de la ciudad 3D">
      <li><span class="teclas"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span> Caminar</li>
      <li><kbd>E</kbd> Interactuar</li>
      <li><span class="teclas"><kbd>Clic</kbd></span> Ir al punto</li>
      <li><span class="teclas"><kbd>Clic der.</kbd></span> + ratón: girar la vista</li>
      <li><kbd>R</kbd> Vista general</li>
      <li><kbd>M</kbd> Reducir movimiento</li>
      <li><kbd>Esc</kbd> Cerrar la conversación</li>
    </ul>
    <p>
      Activa el visor para usar los controles del juego. Presiona Tab para volver a los
      controles de PRISALY.
    </p>
    <!-- DC-SIM-UX-03-R1 (OBS-04.4): cada salida hace una sola cosa. -->
    <dl class="acciones" data-prueba="ayuda-acciones">
      <dt>Salir de pantalla completa</dt><dd>Solo cambia la presentación; la conexión y el intento siguen.</dd>
      <dt>Desconectar</dt><dd>Cierra la conexión con la ciudad 3D; tu intento sigue en curso.</dd>
      <dt>Volver al portal</dt><dd>Abandona esta página; el progreso de la visita se pierde y el intento sigue en curso.</dd>
      <dt>Finalizar investigación</dt><dd>Te lleva al cuestionario (sin retorno a la investigación).</dd>
      <dt>Cerrar sesión</dt><dd>Desde el portal: termina tu sesión de estudiante.</dd>
    </dl>
  `,
  styles: `
    :host { display: block; }
    .controles { display: grid; gap: 8px; margin: 0 0 12px; padding: 0; list-style: none; font-size: 0.9375rem; }
    .controles li { display: flex; align-items: center; gap: 0.375rem; }
    .teclas { display: inline-flex; gap: 0.1875rem; }
    kbd {
      display: inline-grid; place-items: center; min-width: 1.5rem; height: 1.5rem; padding: 0 0.375rem;
      border: 1px solid #c7d5e8; border-bottom: 2px solid #52606d; border-radius: 0.375rem; background: #fff;
      color: #172b4d; font: inherit; font-size: 0.8125rem; font-weight: 700;
    }
    p { margin: 0; font-size: 0.875rem; color: #344968; }
    .acciones { margin: 12px 0 0; font-size: 0.8125rem; }
    .acciones dt { font-weight: 700; color: #172b4d; }
    .acciones dd { margin: 0 0 6px; color: #344968; }
  `,
})
export class AyudaControlesUnreal {}
