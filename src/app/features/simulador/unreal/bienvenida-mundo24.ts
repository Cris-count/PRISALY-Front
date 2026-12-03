import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * DC-FE-SIM-UX-02 (UX-F3) · Pantalla de conexión sobre el visor. Solo dispara la misma conexión de la página; los
 * estados intermedios (conectando, reintentos) los muestra la capa de avisos, nunca un progreso simulado.
 * DC-SIM-UX-03-R1 (OBS-04.1) / R2 (AJ-02): «Conectar ciudad 3D» pide la pantalla completa dentro del mismo gesto del
 * usuario y después conecta; «Conectar sin pantalla completa» conecta en el modo académico.
 */
@Component({
  selector: 'app-bienvenida-mundo24',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="bienvenida" aria-labelledby="titulo-bienvenida" data-prueba="pantalla-conexion">
      <p class="sobretitulo">PRISALY · MUNDO-24</p>
      <h2 id="titulo-bienvenida">Bienvenido a MUNDO-24</h2>
      <p class="subtitulo">Tu entorno de investigación académica</p>
      <p class="detalle">Recorre la ciudad desde el navegador, sin instalar nada en tu computador.</p>
      @if (reconectar()) {
        <p class="detalle">
          Al reconectar regresarás al último acceso o zona confirmada. Tus conversaciones, pistas y
          notas continúan en esta página.
        </p>
      }
      <div class="botones">
        @if (pantallaCompleta()) {
          <button type="button" class="primario" (click)="conectar.emit()">
            {{ reconectar() ? 'Reconectar y recuperar recorrido' : 'Conectar ciudad 3D' }}
          </button>
        } @else {
          <!-- DC-SIM-UX-03-R2 (AJ-02): el recorrido empieza en pantalla completa; la solicitud ocurre en este mismo clic. -->
          <button type="button" class="primario" (click)="conectarInmersivo.emit()" data-prueba="conectar-inmersivo">
            {{ reconectar() ? 'Reconectar y recuperar recorrido' : 'Conectar ciudad 3D' }}
          </button>
          <button type="button" class="secundario" (click)="conectar.emit()" data-prueba="conectar-academico">Conectar sin pantalla completa</button>
        }
      </div>
      @if (!pantallaCompleta()) { <p class="detalle">Se abrirá en pantalla completa. Puedes salir cuando quieras con «Salir de pantalla completa» o Esc.</p> }
    </section>
  `,
  styles: `
    :host { position: absolute; inset: 0; z-index: 4; display: block; }
    .bienvenida {
      height: 100%; box-sizing: border-box; display: grid; align-content: center; justify-items: center; gap: 8px; padding: 24px;
      text-align: center; color: #fff;
      /* Opaco: tapa el aviso «Conecta la ciudad 3D…» de la capa de avisos, que repetiría el mensaje. */
      background:
        radial-gradient(36rem 18rem at 85% 0%, rgb(83 199 255 / 0.22), transparent 70%),
        radial-gradient(30rem 16rem at 10% 110%, rgb(255 161 38 / 0.18), transparent 70%),
        radial-gradient(circle at 50% 35%, #0b315e, #06162b 72%);
    }
    p { margin: 0; }
    .sobretitulo { font-size: 0.75rem; font-weight: 700; letter-spacing: 0.1em; color: #ffad35; }
    h2 { margin: 0; font-size: clamp(1.375rem, 3vw, 2.25rem); line-height: 1.15; white-space: normal; }
    .subtitulo { font-size: clamp(1rem, 1.6vw, 1.25rem); color: #dbe8f7; }
    .detalle { max-width: 48ch; font-size: 0.875rem; color: #c3d5ea; }
    .botones { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 12px; }
    button { min-height: 2.75rem; padding: 8px 24px; border-radius: 999px; font: inherit; font-weight: 700; cursor: pointer; }
    .primario { border: 1px solid #ffa126; background: #ffa126; color: #201000; }
    .primario:hover { background: #ffb24d; }
    .secundario { border: 1px solid rgb(255 255 255 / 0.6); background: transparent; color: #fff; font-weight: 600; }
    button:focus-visible { outline: 3px solid #ffad35; outline-offset: 3px; }
    @media (max-width: 640px) { :host { position: static; } }
  `,
})
export class BienvenidaMundo24 {
  readonly reconectar = input(false);
  readonly pantallaCompleta = input(false);
  readonly conectar = output<void>();
  readonly conectarInmersivo = output<void>();
}
