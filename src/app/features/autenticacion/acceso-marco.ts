import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DEMOSTRACIONES_HABILITADAS } from './entorno-demostracion';
import { M1_PERSONAL_LOCAL } from './m1-personal-http';

export type ModoAcceso = 'personal' | 'estudiante' | 'activacion';

/**
 * DC-UX-LIVING-02 (V3). Escena única de acceso a PRISALY: sustituye la antigua pantalla de selección
 * de rol. Envuelve las pantallas reales (`/login`, `/estudiante/acceso`, `/activacion-docente`) sin
 * tocar sus contratos: elegir una pestaña solo cambia de ruta y nunca concede permisos. La redirección
 * por identidad y rol sigue en manos de la sesión M1, los guards y el Backend.
 *
 * Movimiento ambiental discreto solo aquí (zona de bienvenida): se detiene con movimiento reducido,
 * con la pestaña oculta (`lx-pausa`) y en modo de ahorro gráfico (`lx-ahorro`).
 */
@Component({
  selector: 'app-acceso-marco',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'acceso-marco' },
  template: `
    <section class="login acceso-escena lx-escena" [attr.aria-labelledby]="etiqueta()">
      <div class="acceso-ambiente" aria-hidden="true">
        <span class="acceso-orbe acceso-orbe--azul"></span>
        <span class="acceso-orbe acceso-orbe--naranja"></span>
        <svg
          class="acceso-trazos"
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          focusable="false"
        >
          <defs>
            <linearGradient id="acceso-trazo-azul" x1="0" y1="1" x2="1" y2="0">
              <stop stop-color="#1e7bff" stop-opacity="0" />
              <stop offset=".5" stop-color="#4fd8ff" stop-opacity=".55" />
              <stop offset="1" stop-color="#1e7bff" stop-opacity="0" />
            </linearGradient>
            <linearGradient id="acceso-trazo-naranja" x1="0" y1="0" x2="1" y2="1">
              <stop stop-color="#ffa126" stop-opacity="0" />
              <stop offset=".55" stop-color="#ffc35a" stop-opacity=".5" />
              <stop offset="1" stop-color="#ffa126" stop-opacity="0" />
            </linearGradient>
          </defs>
          <path
            stroke="url(#acceso-trazo-azul)"
            stroke-width="2"
            d="M-40 700C240 560 520 820 860 660S1300 380 1500 430"
          />
          <path
            stroke="url(#acceso-trazo-azul)"
            stroke-width="1"
            d="M-40 780C300 650 560 880 900 740S1320 500 1500 540"
          />
          <path
            stroke="url(#acceso-trazo-naranja)"
            stroke-width="2"
            d="M760 -20C940 140 1100 160 1230 100S1420 50 1500 130"
          />
        </svg>
      </div>

      <div class="escena-acceso-contenido">
        <header class="acceso-marca">
          <img
            class="logo"
            src="images/prisaly-logo.png"
            alt="PRISALY"
            width="320"
            height="240"
            fetchpriority="high"
          />
          <p class="acceso-lema">Aprender · Comprender · Transformar</p>
          <p class="acceso-descripcion">
            Plataforma académica de simulación de casos situacionales
          </p>
        </header>

        <div class="acceso-panel lx-cristal-claro lx-borde-luz">
          @if (selector(); as s) {
            <nav class="lx-segmentado acceso-selector" aria-label="Tipo de acceso">
              <a
                routerLink="/login"
                data-prueba="selector-personal"
                [attr.aria-current]="modo() === 'personal' ? 'page' : null"
                >Personal académico</a
              >
              <a
                [routerLink]="s"
                data-prueba="selector-estudiante"
                [attr.aria-current]="modo() === 'estudiante' ? 'page' : null"
                >Estudiante</a
              >
            </nav>
          }
          <ng-content />
        </div>
      </div>

      <footer class="acceso-pie">
        <ng-content select="[accesoPie]" />
        <p class="pie">
          Psicología social <span aria-hidden="true">/</span> Un espacio para aprender haciendo
        </p>
      </footer>
    </section>
  `,
})
export class AccesoMarco {
  readonly modo = input<ModoAcceso>('personal');
  /** Id del título de la pantalla envuelta (para nombrar la región). */
  readonly etiqueta = input<string | null>(null);

  private readonly qaPersonal = inject(M1_PERSONAL_LOCAL);
  private readonly demostraciones = inject(DEMOSTRACIONES_HABILITADAS) === true;

  /**
   * Ruta de la pestaña «Estudiante»: el acceso real por código cuando el build lo habilita; en el
   * entorno de demostración, su entrada demostrativa. Sin ninguna de las dos, no hay selector.
   */
  protected readonly selector = computed(() =>
    this.modo() === 'activacion'
      ? null
      : this.qaPersonal
        ? '/estudiante/acceso'
        : this.demostraciones
          ? '/acceso-estudiante'
          : null,
  );
}
