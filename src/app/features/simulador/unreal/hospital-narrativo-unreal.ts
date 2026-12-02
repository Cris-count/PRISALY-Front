import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { LibretaStore } from '../investigacion/libreta.store';
import { HospitalUnreal, ProgresoInteriorUnreal } from './hospital-unreal';
import { PLAZA_UNREAL } from './correspondencia-mundo';

/** Estado de un lugar, derivado solo del progreso que ya lleva `HospitalUnreal`. */
export type EstadoLugar = 'pendiente' | 'en_curso' | 'terminada';

export function estadoLugar(lugar: ProgresoInteriorUnreal): EstadoLugar {
  if (lugar.npcs.length > 0 && lugar.npcs.every((n) => n.estado === 'completado')) return 'terminada';
  return lugar.visitado || lugar.npcs.some((n) => n.estado !== 'pendiente') ? 'en_curso' : 'pendiente';
}

const ETIQUETA_LUGAR: Record<EstadoLugar, string> = {
  pendiente: 'Pendiente',
  en_curso: 'En curso',
  terminada: 'Terminada',
};

export interface DestinoUnreal {
  readonly zonaId: string;
  readonly nombre: string;
}

/**
 * Panel de investigación del simulador (zona E de DC-FE-SIM-UX-02).
 * Los lugares son los del recorrido visible: con un caso aplicado, solo sus edificios y personajes (M3/M5); en la
 * demostración, los interiores de MUNDO-24. «Caminar a…» envía la misma orden `avatar.irA` que antes (la página).
 * DC-SIM-UX-01: la conversación se muestra sobre el vídeo (`ConversacionOverlayUnreal`); aquí no se duplica. La libreta
 * completa (diálogo) la abre la página desde la navegación; aquí queda su resumen.
 */
@Component({
  selector: 'app-hospital-narrativo-unreal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hospital.enInterior()) {
      <section class="interior" aria-labelledby="hospital-titulo">
        <p class="sobretitulo">Estás dentro de</p>
        <h2 id="hospital-titulo">{{ hospital.edificioActivo()?.nombre }}</h2>
        @if (!hospital.modal()) { <p class="indicacion" data-prueba="indicacion-interior">{{ indicacion() }}</p> }
      </section>
    }
    @if (hospital.error()) { <p class="alerta" role="alert">{{ hospital.error() }}</p> }

    <section aria-labelledby="recorrido-titulo" data-prueba="panel-recorrido">
      <div class="titulo-seccion">
        <h2 id="recorrido-titulo">Lugares de la investigación</h2>
      </div>
      @if (!recorridoListo()) {
        <p class="vacio" data-prueba="lugares-pendientes">Los lugares de tu caso aparecen cuando la ciudad 3D confirma el caso.</p>
      } @else {
        @if (plaza(); as p) {
          <button type="button" class="caminar plaza" [disabled]="!puedeCaminar()" (click)="caminar.emit(p.zonaId)">{{ p.nombre }}</button>
        }
        <ul class="lugares">
          @for (lugar of lugares(); track lugar.edificioId) {
            <li class="lugar" [class.terminada]="lugar.estado === 'terminada'" [class.en-curso]="lugar.estado === 'en_curso'">
              <div class="lugar-cabecera">
                <h3>{{ lugar.nombre }}</h3>
                <span class="insignia" data-prueba="estado-lugar">{{ etiqueta[lugar.estado] }}</span>
              </div>
              <p class="visita">{{ lugar.visitado ? 'Interior visitado' : 'Interior por visitar' }}</p>
              <ul class="personas" [attr.aria-label]="'Personas en ' + lugar.nombre">
                @for (npc of lugar.npcs; track npc.espacialId) {
                  <li>
                    <span class="punto" [class.completado]="npc.estado === 'completado'" [class.en-curso]="npc.estado === 'en_curso'" aria-hidden="true"></span>
                    {{ npc.nombre }}: {{ npc.estado === 'completado' ? 'Conversación terminada' : npc.estado === 'en_curso' ? 'Conversación en curso' : 'Por conversar' }}
                  </li>
                }
              </ul>
              @if (lugar.destino; as d) {
                <button type="button" class="caminar" [disabled]="!puedeCaminar()" (click)="caminar.emit(d.zonaId)">{{ d.nombre }}</button>
              }
            </li>
          } @empty {
            <li class="vacio">No hay lugares habilitados para este caso.</li>
          }
        </ul>
      }
    </section>

    <section aria-labelledby="pistas-hospital" data-prueba="panel-libreta">
      <div class="titulo-seccion">
        <h2 id="pistas-hospital">Pistas de tu libreta ({{ libreta.estado().pistas.length }})</h2>
      </div>
      @for (pista of libreta.estado().pistas; track pista.id) {
        <article class="pista"><h3>{{ pista.titulo }}</h3><p>{{ pista.descripcion }}</p><p class="origen">Origen: {{ pista.origen.lugar }}</p></article>
      } @empty {
        <p class="vacio">{{ hospital.casoAplicado()
          ? 'Las conversaciones de este caso no generan pistas automáticas. Registra lo que descubras en «Mis notas» de la libreta.'
          : 'Todavía no has obtenido pistas. En la demostración aparecen cuando un personaje te entrega información.' }}</p>
      }
      @if (libreta.estado().notas.length) { <p class="nota-conteo">Notas personales: {{ libreta.estado().notas.length }}</p> }
      <p class="aviso-progreso" data-prueba="aviso-progreso">Las conversaciones y la libreta se conservan mientras sigas en esta página: al entrar y salir de edificios, al desconectar y reconectar o al cambiar a pantalla completa. Se pierden al volver al portal, recargar o cerrar sesión: no se guardan en el servidor.</p>
    </section>
  `,
  styles: `
    :host { display:grid; gap:var(--sim-espacio-4, 16px); color:var(--sim-texto, #172b4d); min-width:0; }
    section { min-width:0; }
    h2, h3 { white-space:normal; overflow-wrap:break-word; }
    h2 { margin:0; font-size:1rem; line-height:1.3; }
    h3 { margin:0; font-size:.9375rem; line-height:1.3; }
    p { margin:0; }
    .titulo-seccion { display:grid; gap:2px; margin-bottom:var(--sim-espacio-3, 12px); }
    .interior { padding:var(--sim-espacio-3, 12px) var(--sim-espacio-4, 16px); border:1px solid var(--sim-borde, #dbe2ec);
      border-radius:var(--sim-radio-l, 12px); background:var(--sim-superficie-suave, #edf4ff); }
    .sobretitulo { font-size:.75rem; font-weight:700; letter-spacing:.04em; text-transform:uppercase; color:var(--sim-texto-2, #344968); }
    .interior > h2 { font-size:1.125rem; }
    .indicacion { margin-top:var(--sim-espacio-1, 4px); color:var(--sim-texto-2, #344968); font-size:.875rem; }
    .alerta { padding:var(--sim-espacio-2, 8px) var(--sim-espacio-3, 12px); border:1px solid #f1b0a8; border-radius:var(--sim-radio, 8px);
      background:#fdecea; color:#8a1c12; font-size:.875rem; }
    .lugares, .personas { margin:0; padding:0; list-style:none; }
    .lugares { display:grid; gap:var(--sim-espacio-2, 8px); }
    .lugar { display:grid; gap:var(--sim-espacio-1, 4px); padding:var(--sim-espacio-3, 12px); border:1px solid var(--sim-borde, #dbe2ec);
      border-radius:var(--sim-radio-l, 12px); background:var(--sim-superficie, #fff); box-shadow:var(--sim-sombra, 0 2px 8px #17314f0d); }
    .lugar.en-curso { border-color:#9cc0ec; }
    .lugar.terminada { border-color:#9fd2b5; }
    .lugar-cabecera { display:flex; align-items:center; justify-content:space-between; gap:var(--sim-espacio-2, 8px); }
    .insignia { flex:none; padding:2px 8px; border:1px solid var(--sim-borde, #dbe2ec); border-radius:999px; font-size:.75rem; font-weight:700;
      color:var(--sim-texto-2, #344968); background:var(--sim-fondo, #f4f6fa); }
    .en-curso .insignia { border-color:#9cc0ec; background:#edf4ff; color:#073575; }
    .terminada .insignia { border-color:#9fd2b5; background:#e6f4ec; color:#1d6b45; }
    .visita { font-size:.8125rem; color:var(--sim-texto-2, #344968); }
    .personas li { display:flex; align-items:baseline; gap:6px; font-size:.875rem; }
    .punto { flex:none; width:8px; height:8px; border-radius:50%; border:1.5px solid #8796ab; transform:translateY(-1px); }
    .punto.en-curso { border-color:#0755d9; background:#0755d9; opacity:.55; }
    .punto.completado { border-color:#1d6b45; background:#1d6b45; }
    .caminar { justify-self:start; margin-top:var(--sim-espacio-1, 4px); min-height:2.25rem; padding:6px 12px; border:1px solid #9cb3cf;
      border-radius:var(--sim-radio, 8px); background:var(--sim-superficie, #fff); color:#073575; font:inherit; font-size:.875rem;
      font-weight:600; cursor:pointer; transition:background-color .2s ease, border-color .2s ease; }
    .caminar.plaza { margin:0 0 var(--sim-espacio-2, 8px); }
    .caminar:hover:not(:disabled) { border-color:#0755d9; background:#edf4ff; }
    .caminar:disabled { opacity:.55; cursor:default; }
    .pista { padding:var(--sim-espacio-2, 8px) var(--sim-espacio-3, 12px); border:1px solid var(--sim-borde, #dbe2ec);
      border-radius:var(--sim-radio, 8px); margin-bottom:var(--sim-espacio-2, 8px); background:var(--sim-superficie, #fff); }
    .pista p { font-size:.875rem; }
    .origen, .nota-conteo, .aviso-progreso { font-size:.8125rem; color:var(--sim-texto-2, #344968); }
    .aviso-progreso { margin-top:var(--sim-espacio-2, 8px); }
    .vacio { font-size:.875rem; color:var(--sim-texto-2, #344968); }
    :focus-visible { outline:3px solid #b45309; outline-offset:2px; }
    @media (prefers-reduced-motion: reduce) { .caminar { transition:none; } }
  `,
})
export class HospitalNarrativoUnreal {
  readonly hospital = inject(HospitalUnreal);
  readonly libreta = inject(LibretaStore);
  /** Destinos que la página ofrece (los mismos de «Caminar a…»). */
  readonly destinos = input<readonly DestinoUnreal[]>([]);
  /** Conectado, sin conversación ni libreta abiertas y en el exterior. */
  readonly puedeCaminar = input(false);
  /** Con un caso por aplicar (estudiante o vista previa), false hasta que la ciudad confirma `caso.configurar`. */
  readonly recorridoListo = input(true);
  readonly caminar = output<string>();
  readonly etiqueta = ETIQUETA_LUGAR;

  readonly lugares = computed(() =>
    this.hospital.recorridoVisible().map((lugar) => ({
      ...lugar,
      estado: estadoLugar(lugar),
      destino: this.destinos().find((d) => d.zonaId === lugar.zonaId) ?? null,
    })),
  );
  readonly plaza = computed(() => this.destinos().find((d) => d.zonaId === PLAZA_UNREAL.zonaId) ?? null);
  /**
   * DC-SIM-UX-03-R1: con un caso aplicado, la indicación nombra solo a las personas del caso en este interior (antes
   * citaba al paciente de la demostración aunque no estuviera habilitado). La forma de salir es la de la ficha.
   */
  readonly indicacion = computed(() => {
    const interior = this.hospital.edificioActivo();
    if (!interior) return '';
    if (!this.hospital.casoAplicado()) return interior.indicaciones;
    const nombres = this.hospital.recorridoVisible().find((l) => l.edificioId === interior.edificioId)?.npcs.map((n) => n.nombre) ?? [];
    const salida = interior.indicaciones.split('conversar. ')[1] ?? '';
    if (!nombres.length) return `En este caso no hay personas con quien conversar aquí. ${salida}`.trim();
    const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} o ${nombres.at(-1)}` : nombres[0];
    return `Acércate a ${lista} y pulsa E para conversar. ${salida}`.trim();
  });
}
