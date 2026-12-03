import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ContextoAcademicoUnreal, VistaPreviaDocenteUnreal } from './acceso-simulador';
import { CasosM3Api } from '../../academico/casos-m3.api';
import { PortalEstudianteApi } from '../../estudiante/portal-estudiante.api';
import type { GuionM3 } from '../narrativa/adaptador-guion-m3';
import type { GuionNarrativo } from '../narrativa/narrativa.models';
import { cargarCatalogoVisual, derivarCasoConfigurar, guionMotorParaPuesto, nuevoContextoVisual } from './caso-visual';
import {
  ChangeDetectionStrategy,
  Component,
  untracked,
  DestroyRef,
  ElementRef,
  InjectionToken,
  NgZone,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { SESION_VISUAL_UNREAL, validarSesionVisual } from './configuracion-unreal';
import {
  CORRESPONDENCIA_MUNDO_UNREAL,
  PLAZA_UNREAL,
  edificioPorZonaUnreal,
} from './correspondencia-mundo';
import { INTERIORES_NARRATIVOS_UNREAL } from './interiores-narrativos-unreal';
import { LibretaPanel } from '../investigacion/libreta-panel';
import { AyudaControlesUnreal } from './ayuda-controles-unreal';
import { ExpedienteCasoUnreal } from './expediente-caso-unreal';
import { HerramientaInmersiva, HudInmersivoUnreal } from './hud-inmersivo-unreal';
import { ConfirmacionSimulador } from './confirmacion-simulador';
import { BienvenidaMundo24 } from './bienvenida-mundo24';
import { RelojIntento } from '../../estudiante/reloj-intento';
import { TemporizadorIntento } from '../../estudiante/temporizador-intento';
import { mensajePortal } from '../../estudiante/mensajes-portal';
import { CARGAR_ESQUEMAS_UNREAL } from './protocolo/cargar-esquemas-browser';
import { Mensaje } from './protocolo/validador-mensaje';
import { PuenteUnreal } from './puente/puente-unreal';
import { FABRICA_REPRODUCTOR_UNREAL, ReproductorUnreal } from './reproductor-unreal';
import { LibretaStore } from '../investigacion/libreta.store';
import { AdaptadorPistasNarrativas } from '../services/adaptador-pistas-narrativas';
import { CoordinadorNarrativoInteriores } from '../services/coordinador-narrativo-interiores';
import { HospitalUnreal } from './hospital-unreal';
import { ConversacionOverlayUnreal } from './conversacion-overlay-unreal';
import { HospitalNarrativoUnreal } from './hospital-narrativo-unreal';
import { avisoConexion } from './aviso-interaccion';
import { AvisosVisorMundo } from './avisos-visor-mundo';

const ERROR_MOVIMIENTO = 'La ciudad no aceptó ese destino. Prueba de nuevo o camina con W A S D.';
const DESTINO_ACEPTADO = 'Destino aceptado. Esperando confirmación de ubicación.';

/**
 * DC-FE-SIM-UX-02: un solo nombre visible por edificio, el de su ficha de MUNDO-24 (Hospital Central, Comisaría
 * Sectorial, Fiscalía de Turno). Antes convivían «Policía», «Comisaría» y «Hospital» según el texto. Los
 * identificadores (zonas, puertas, edificios) no cambian.
 */
function nombreEdificio(zonaId: string): string | null {
  return INTERIORES_NARRATIVOS_UNREAL.find((interior) => interior.zonaId === zonaId)?.nombre ?? null;
}

type SeccionPanel = 'recorrido' | 'caso' | 'ayuda';
const TITULO_SECCION: Record<SeccionPanel, string> = {
  recorrido: 'Tu investigación',
  caso: 'Caso',
  ayuda: 'Ayuda y controles',
};

/**
 * FE-UX-09: esperas antes de cada reintento automático tras perder un recorrido ya confirmado. La lista acota los
 * intentos (el reproductor PS2 sigue con `MaxReconnectAttempts` 0 y no hay reconexión ilimitada); agotada, la
 * página vuelve al botón manual. Cada intento crea reproductor y puente nuevos y recupera con `estado.restaurar`.
 */
export const RETARDOS_RECONEXION_UNREAL = new InjectionToken<readonly number[]>('RETARDOS_RECONEXION_UNREAL', {
  factory: () => [1000, 3000, 8000],
});

/** Acceso de integración visual. No crea intentos, pistas ni evaluaciones académicas. */
@Component({
  selector: 'app-simulador-unreal-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HospitalNarrativoUnreal, AvisosVisorMundo, ConversacionOverlayUnreal, LibretaPanel, AyudaControlesUnreal,
    ExpedienteCasoUnreal, HudInmersivoUnreal, ConfirmacionSimulador, TemporizadorIntento,
    BienvenidaMundo24,
  ],
  providers: [
    LibretaStore,
    AdaptadorPistasNarrativas,
    CoordinadorNarrativoInteriores,
    HospitalUnreal,
  ],
  template: `
    <div class="sim" #raiz [class.sin-panel]="!panelAbierto()" [class.inmersivo]="pantallaCompleta()">
      <!-- Zona A · identidad y estado real de la conexión -->
      <header class="sim-cabecera">
        <div class="marca">
          <img src="images/prisaly-logo.png" alt="PRISALY" width="43" height="32" />
          <div>
            <p class="producto">MUNDO-24</p>
            <p class="lema">Entorno de investigación inmersiva</p>
          </div>
        </div>
        <div class="cabecera-der">
          @if (esRecorridoAcademico) { <app-temporizador-intento [oscuro]="true" class="oscuro-contexto" /> }
          <p class="conexion" [attr.data-estado]="estadoConexion().tipo" data-prueba="estado-conexion">
            <span class="indicador" aria-hidden="true"></span>{{ estadoConexion().texto }}
          </p>
          @if (asignacion) {
            <button type="button" class="inmersivo-btn" (click)="alternarPantallaCompleta()" data-prueba="pantalla-completa">Pantalla completa</button>
          }
        </div>
      </header>

      <!-- Zona B · contexto académico -->
      <section class="sim-contexto" aria-labelledby="titulo-caso">
        <div class="contexto-principal">
          <div class="titulo-linea">
            <h1 id="titulo-caso">{{ tituloAcademico || 'Ciudad 3D en PRISALY' }}</h1>
            <p class="modo" data-prueba="modo">{{ modo }}</p>
          </div>
          @if (asignacion) {
            @if (esVistaPrevia) {
              <p class="aviso-modo" data-prueba="aviso-vista-previa">
                Vista previa docente del caso guardado. No crea intentos ni evaluaciones. Solo se
                habilitan los edificios y personajes del caso.
                @if (personajesCaso().length) {
                  Personajes: {{ personajesCaso().join(', ') }}.
                }
              </p>
            } @else if (esRecorridoAcademico) {
              <p class="aviso-modo" data-prueba="aviso-recorrido-academico">
                Recorrido de tu caso. Solo están abiertos los edificios y personajes de tu investigación;
                tu progreso académico lo guarda el servidor.
              </p>
            } @else {
              <p class="aviso-modo">
                Recorrido demostrativo por Hospital, Comisaría y Fiscalía. Las conversaciones y la libreta
                se conservan mientras permanezcas en esta página.
              </p>
            }
          }
        </div>
        @if (asignacion) {
          <dl class="indicadores">
            <div>
              <dt>Conversaciones</dt>
              <dd data-prueba="contador-conversaciones">
                @if (recorridoListo()) {
                  {{ hospital.conversacionesTerminadas() }} de {{ hospital.totalConversaciones() }} terminadas
                } @else {
                  Al confirmar el caso
                }
              </dd>
            </div>
            <div>
              <dt>Ubicación</dt>
              <dd data-prueba="ubicacion">{{ ubicacion() }}</dd>
            </div>
          </dl>
        }
      </section>

      <div class="sim-cuerpo">
        <!-- Zona C · navegación del simulador (solo funciones existentes) -->
        @if (asignacion) {
          <nav class="sim-nav" aria-label="Secciones del simulador">
            <button type="button" [attr.aria-pressed]="panelAbierto() && seccion() === 'recorrido'" (click)="mostrar('recorrido')">Recorrido</button>
            <button type="button" [attr.aria-pressed]="panelAbierto() && seccion() === 'caso'" (click)="mostrar('caso')">Caso</button>
            <button type="button" [disabled]="!hospital.puedeAbrirLibreta()" (click)="hospital.abrirLibreta()">Libreta ({{ libreta.estado().pistas.length }})</button>
            <button type="button" [attr.aria-pressed]="panelAbierto() && seccion() === 'ayuda'" (click)="mostrar('ayuda')">Ayuda</button>
          </nav>
        }

        <!-- Zona D · visor (protagonista) -->
        <div class="sim-centro">
          @if (!asignacion) {
            <section class="pendiente" aria-labelledby="titulo-disponibilidad">
              <h2 id="titulo-disponibilidad">Ciudad 3D pendiente de habilitación</h2>
              <p>
                La ciudad 3D todavía no está disponible en este entorno. Abrir un caso de demostración
                no la conecta.
              </p>
              <p>Puedes volver al portal y continuar el cuestionario sin el simulador.</p>
            </section>
          }
          <div class="escena" [hidden]="!asignacion">
            <div
              #visor
              class="visor"
              tabindex="0"
              role="region"
              aria-label="Visor de la ciudad 3D"
              (focusin)="foco.set(true)"
              (focusout)="foco.set(false)"
            ></div>
            <app-avisos-visor-mundo [aviso]="avisoInteraccion()" [conexion]="avisoConexion()" />
            <app-conversacion-overlay-unreal (conversacionCerrada)="enfocarVisor()" />
            @if (asignacion && !conectado() && !ocupado() && reintento() === null) {
              <app-bienvenida-mundo24 [reconectar]="hospital.ultimaZona() !== null" [pantallaCompleta]="pantallaCompleta()"
                (conectar)="conectar()" (conectarInmersivo)="conectarInmersivo()" />
            }
            @if (pantallaCompleta()) {
              <app-hud-inmersivo-unreal
                [ubicacion]="ubicacion()"
                [conexion]="estadoConexion().texto"
                [conversaciones]="recorridoListo() ? hospital.conversacionesTerminadas() + ' de ' + hospital.totalConversaciones() : '—'"
                [academico]="esRecorridoAcademico"
                [puedeFinalizar]="puedeFinalizar()"
                [libretaDisponible]="hospital.puedeAbrirLibreta()"
                [conversacion]="hospital.modal()"
                [activa]="panelAbierto() ? seccion() : null"
                (salir)="alternarPantallaCompleta()"
                (herramienta)="herramientaInmersiva($event)"
                (libreta)="hospital.abrirLibreta()"
                (finalizar)="pedirFinalizar()"
              />
            }
            @if (requiereReproduccion()) {
              <div class="reproduccion">
                <button type="button" class="primario" (click)="reproducir()">Reproducir ciudad</button>
              </div>
            }
          </div>
          @if (error()) {
            <p class="alerta" role="alert">{{ error() }}</p>
          }
        </div>

        <!-- Zona E · panel de investigación plegable -->
        @if (asignacion) {
          <aside class="sim-panel" aria-labelledby="titulo-panel">
            <div class="panel-cabecera">
              <h2 id="titulo-panel" [class.visualmente-oculto]="!panelAbierto()">{{ tituloSeccion() }}</h2>
              <button type="button" class="plegar" aria-controls="panel-investigacion" [attr.aria-expanded]="panelAbierto()"
                (click)="panelAbierto.set(!panelAbierto())">
                {{ panelAbierto() ? 'Ocultar panel' : 'Mostrar panel' }}
              </button>
            </div>
            <div id="panel-investigacion" class="panel-cuerpo" [hidden]="!panelAbierto()">
              <app-hospital-narrativo-unreal
                [hidden]="seccion() !== 'recorrido'"
                [destinos]="destinosDisponibles()"
                [puedeCaminar]="conectado() && !hospital.ocupado() && !hospital.enInterior()"
                [recorridoListo]="recorridoListo()"
                (caminar)="caminarA($event)"
              />
              @if (seccion() === 'caso') {
                <app-expediente-caso-unreal data-prueba="panel-caso" [guion]="guionCaso()" [titulo]="tituloAcademico" [modo]="modo"
                  [academico]="esRecorridoAcademico" [vistaPrevia]="esVistaPrevia" [cargando]="cargandoGuion()" />
              }
              @if (seccion() === 'ayuda') {
                <app-ayuda-controles-unreal data-prueba="panel-ayuda" />
              }
            </div>
          </aside>
        }
      </div>

      <!-- Zona F · barra inferior -->
      <footer class="sim-pie">
        <button type="button" (click)="pedirVolver()" data-prueba="volver-portal">
          {{ esVistaPrevia ? 'Volver al panel docente' : 'Volver al portal académico' }}
        </button>
        <div class="pie-centro">
          <p role="status" aria-live="polite" class="estado">{{ estado() }}</p>
          @if (avisoPantalla()) { <p class="pista-uso" role="status" data-prueba="aviso-pantalla-completa">{{ avisoPantalla() }}</p> }
          @if (asignacion) {
            <p class="pista-uso" data-prueba="indicacion-pie">
              @if (hospital.enInterior()) {
                Para salir, camina hasta la puerta del vestíbulo
              } @else if (conectado()) {
                Haz clic en el visor para caminar · Tab vuelve a los controles de PRISALY
              } @else if (esRecorridoAcademico) {
                Conecta la ciudad para investigar · «Finalizar investigación» te lleva al cuestionario
              }
            </p>
          }
        </div>
        @if (asignacion) {
          <button type="button" (click)="desconectar()" [disabled]="!ocupado() && !conectado()">Desconectar</button>
        }
        @if (puedeFinalizar()) {
          <button type="button" class="primario" (click)="pedirFinalizar()" data-prueba="finalizar-investigacion">Finalizar investigación</button>
        }
      </footer>
      <!-- DC-SIM-UX-03-R2 (AJ-03): dentro de .sim para que se vean también en pantalla completa. -->
      @if (hospital.libretaAbierta()) { <app-libreta-panel (cerrar)="hospital.cerrarLibreta()" /> }
      @if (confirmando() === 'finalizar') {
        <app-confirmacion-simulador id="finalizar" titulo="¿Finalizar la investigación?"
          [lineas]="['Al finalizar la investigación pasarás al cuestionario. No podrás volver a la fase de investigación de este intento.']"
          textoConfirmar="Sí, ir al cuestionario" textoCancelar="Seguir investigando" textoOcupado="Abriendo el cuestionario…"
          [ocupado]="finalizando()" [error]="errorFinalizar()" (confirmar)="finalizarInvestigacion()" (cancelar)="cancelarConfirmacion()" />
      }
      @if (confirmando() === 'salir') {
        <app-confirmacion-simulador id="salir" titulo="¿Volver al portal académico?"
          [lineas]="avisoSalida" textoConfirmar="Volver al portal" textoCancelar="Seguir en el simulador"
          (confirmar)="volverAlPortal()" (cancelar)="cancelarConfirmacion()" />
      }
    </div>
  `,
  styles: `
    /*
     * DC-FE-SIM-UX-02 · Propuesta D. Tokens propios del simulador con los valores oficiales de DESIGN.md (azul
     * institucional, naranja de acción como acento). Se declaran aquí para no tocar los estilos globales.
     * DC-UX-LIVING-MASTER-01 (V8): valores alineados con PRISALY Living Experience. Sin desenfoques ni animaciones
     * decorativas: la ruta activa «lx-ahorro» y el vídeo de Pixel Streaming conserva la GPU.
     */
    :host {
      --sim-institucional: #06162b;
      --sim-banner: #0b315e;
      --sim-interaccion: #1557a5;
      --sim-acento: #ffa126;
      --sim-acento-hover: #ffb24d;
      --sim-acento-texto: #201000;
      --sim-fondo: #f3f6fa;
      --sim-superficie: #fff;
      --sim-superficie-suave: #eaf3fc;
      --sim-texto: #0f2440;
      --sim-texto-2: #344968;
      --sim-borde: #dbe2ec;
      --sim-error-fondo: #fdecea;
      --sim-foco: #b45309;
      --sim-radio: 10px;
      --sim-radio-l: 16px;
      --sim-sombra: 0 1px 2px rgb(6 22 43 / 0.06), 0 8px 24px rgb(6 22 43 / 0.08);
      --sim-espacio-1: 4px;
      --sim-espacio-2: 8px;
      --sim-espacio-3: 12px;
      --sim-espacio-4: 16px;
      --sim-espacio-5: 24px;
      --sim-transicion: 0.2s ease;
      /*
       * Alto que se reserva a la barra global de la aplicación, cabecera, contexto, pestañas y barra inferior para que
       * el vídeo 16:9 quepa sin desplazarse (medido en 1366×768 y 1920×1080).
       */
      --sim-reserva-vertical: 18.5rem;
      display: block;
      min-width: 0;
      color: var(--sim-texto);
      background: var(--sim-fondo);
      font-family: var(--lx-fuente, inherit);
    }
    .sim {
      min-height: 100vh;
      display: grid;
      grid-template-rows: auto auto 1fr auto;
    }
    h1, h2 { white-space: normal; overflow-wrap: break-word; }
    p { margin: 0; }
    button {
      min-height: 2.5rem;
      padding: var(--sim-espacio-2) var(--sim-espacio-4);
      border: 1px solid #9cb3cf;
      border-radius: var(--sim-radio);
      color: var(--sim-banner);
      background: var(--sim-superficie);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
      transition: background-color var(--sim-transicion), border-color var(--sim-transicion);
    }
    button:hover:not(:disabled) { border-color: var(--sim-interaccion); background: var(--sim-superficie-suave); }
    button:disabled { opacity: 0.55; cursor: default; }
    button.primario {
      border-color: var(--sim-acento);
      background: var(--sim-acento);
      color: var(--sim-acento-texto);
      font-weight: 700;
    }
    button.primario:hover:not(:disabled) { background: var(--sim-acento-hover); border-color: var(--sim-acento-hover); }
    .visor:focus-visible, button:focus-visible, a:focus-visible {
      outline: 3px solid var(--sim-foco);
      outline-offset: 3px;
    }
    .visualmente-oculto {
      position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap;
    }

    /* Zona A */
    .sim-cabecera {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--sim-espacio-4);
      padding: 6px var(--sim-espacio-5);
      color: #fff;
      /* Luz ambiental estática (sin animación) y trazo azul-naranja de la identidad. */
      background:
        radial-gradient(28rem 6rem at 100% 0%, rgb(83 199 255 / 0.18), transparent 70%),
        linear-gradient(100deg, var(--sim-institucional), var(--sim-banner));
      border-bottom: 3px solid transparent;
      border-image: linear-gradient(90deg, #53c7ff, var(--sim-acento)) 1;
    }
    .marca { display: flex; align-items: center; gap: var(--sim-espacio-3); min-width: 0; }
    .marca img { width: auto; height: 32px; padding: 2px 4px; border-radius: var(--sim-radio); background: #fff; }
    .producto { font-family: var(--lx-fuente-titulos, inherit); font-weight: 800; letter-spacing: 0.08em; white-space: nowrap; }
    .lema { font-size: 0.8125rem; color: #cfe0f5; }
    .conexion {
      display: inline-flex;
      align-items: center;
      gap: var(--sim-espacio-2);
      padding: var(--sim-espacio-1) var(--sim-espacio-3);
      border: 1px solid rgb(255 255 255 / 0.35);
      border-radius: 999px;
      font-size: 0.8125rem;
      font-weight: 700;
      white-space: nowrap;
    }
    .indicador { width: 10px; height: 10px; border-radius: 50%; background: #9fb2c8; }
    .conexion[data-estado='conectada'] .indicador { background: #4cc38a; }
    .conexion[data-estado='progreso'] .indicador { background: #ffad35; }
    .conexion[data-estado='problema'] .indicador { background: #ff8a7a; }

    /* Zona B */
    .sim-contexto {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--sim-espacio-2) var(--sim-espacio-5);
      padding: var(--sim-espacio-3) var(--sim-espacio-5) var(--sim-espacio-3);
    }
    .contexto-principal { min-width: 0; flex: 1 1 28rem; }
    .titulo-linea { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sim-espacio-1) var(--sim-espacio-3); }
    .modo {
      display: inline-block;
      padding: 2px var(--sim-espacio-2);
      border-radius: 999px;
      background: #ffead4;
      color: #713600;
      font-size: 0.75rem;
      font-weight: 700;
    }
    h1 { margin: 0; font-family: var(--lx-fuente-titulos, inherit); font-size: clamp(1.25rem, 2vw, 1.625rem); line-height: 1.2; letter-spacing: -0.01em; color: var(--sim-institucional); }
    .aviso-modo { max-width: 80ch; margin-top: 2px; font-size: 0.8125rem; line-height: 1.4; color: var(--sim-texto-2); }
    .indicadores { display: flex; flex-wrap: wrap; gap: var(--sim-espacio-2); margin: 0; }
    .indicadores > div {
      padding: 6px var(--sim-espacio-3);
      border: 1px solid var(--sim-borde);
      border-radius: var(--sim-radio-l);
      background: var(--sim-superficie);
      box-shadow: var(--sim-sombra);
    }
    .indicadores dt { font-size: 0.75rem; color: var(--sim-texto-2); }
    .indicadores dd { margin: 0; font-weight: 700; font-size: 0.9375rem; }

    /*
     * Cuerpo: C (pestañas) sobre D | E. El contenedor global de la aplicación limita el ancho a 1280 px, así que la
     * navegación va en una fila compacta en lugar de una columna lateral: el ancho se lo queda el visor.
     */
    .sim-cuerpo {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 18rem;
      align-items: start;
      align-content: start;
      gap: var(--sim-espacio-4);
      padding: 0 var(--sim-espacio-5) var(--sim-espacio-4);
      min-width: 0;
    }
    .sin-panel .sim-cuerpo { grid-template-columns: minmax(0, 1fr) auto; }
    .sim-nav { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: var(--sim-espacio-2); }
    .sim-nav button { min-height: 2.25rem; padding-block: var(--sim-espacio-1); }
    .sim-nav button[aria-pressed='true'] { border-color: #f5b98a; background: #ffead4; color: #713600; }
    .sim-centro { display: grid; gap: var(--sim-espacio-3); min-width: 0; }

    /* Zona D: el vídeo conserva 16:9 y nunca supera el alto disponible. */
    .escena {
      position: relative;
      width: min(100%, calc((100vh - var(--sim-reserva-vertical)) * 16 / 9));
      min-width: min(100%, 20rem);
      margin-inline: auto;
      border-radius: var(--sim-radio-l);
      overflow: hidden;
      box-shadow: 0 0 0 1px rgb(6 22 43 / 0.08), 0 12px 32px rgb(6 22 43 / 0.18);
    }
    .escena[hidden] { display: none; }
    .visor {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      background: radial-gradient(circle at 50% 40%, #0b315e, var(--sim-institucional) 70%);
    }
    .visor video,
    .visor #streamingVideo,
    .visor > * {
      width: 100% !important;
      height: 100% !important;
      object-fit: contain;
      display: block;
    }
    .reproduccion { position: absolute; inset: 0; z-index: 4; display: grid; place-items: center; background: rgb(6 22 43 / 0.6); }
    .pendiente, .alerta {
      padding: var(--sim-espacio-3) var(--sim-espacio-4);
      border: 1px solid var(--sim-borde);
      border-radius: var(--sim-radio-l);
      background: var(--sim-superficie);
    }
    .pendiente h2 { margin: 0 0 var(--sim-espacio-2); font-size: 1.125rem; }
    .pendiente p + p { margin-top: var(--sim-espacio-2); }
    .alerta { border-color: #f1b0a8; background: var(--sim-error-fondo); color: #8a1c12; }

    /* Zona E */
    .sim-panel {
      display: grid;
      gap: var(--sim-espacio-3);
      min-width: 0;
      max-height: max(16rem, calc(100vh - 21rem));
      overflow-y: auto;
      padding: var(--sim-espacio-4);
      border: 1px solid var(--sim-borde);
      border-radius: var(--sim-radio-l);
      background: #fbfcfe;
      box-shadow: var(--sim-sombra);
    }
    .sin-panel .sim-panel { padding: var(--sim-espacio-2); max-height: none; }
    .panel-cabecera { display: flex; align-items: center; justify-content: space-between; gap: var(--sim-espacio-2); }
    .panel-cabecera h2 { margin: 0; font-size: 1rem; }
    .plegar { flex: none; min-height: 2.25rem; padding: var(--sim-espacio-1) var(--sim-espacio-3); font-size: 0.8125rem; white-space: nowrap; }
    .panel-cuerpo[hidden], app-hospital-narrativo-unreal[hidden] { display: none; }

    /* Zona F */
    .sim-pie {
      position: sticky;
      bottom: 0;
      z-index: 5;
      display: flex;
      align-items: center;
      gap: var(--sim-espacio-4);
      padding: var(--sim-espacio-2) var(--sim-espacio-5);
      border-top: 1px solid var(--sim-borde);
      background: rgb(255 255 255 / 0.96);
    }
    .pie-centro { flex: 1; min-width: 0; display: grid; gap: 2px; }
    .estado { font-size: 0.875rem; font-weight: 600; }
    .pista-uso { font-size: 0.8125rem; color: var(--sim-texto-2); }
    .pista-uso:empty { display: none; }

    .cabecera-der { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--sim-espacio-3); }
    .inmersivo-btn { min-height: 2.25rem; border-color: rgb(255 255 255 / 0.5); background: transparent; color: #fff; }
    .inmersivo-btn:hover:not(:disabled) { background: var(--sim-banner); }
    /*
     * DC-SIM-UX-03-R1 · modo inmersivo (OBS-04.1/04.2): el mismo contenedor en pantalla completa. El vídeo ocupa el
     * máximo 16:9 que cabe; el resto de zonas se ocultan y las herramientas flotan (HUD y panel).
     */
    .sim.inmersivo { display: grid; place-items: center; min-height: 100vh; background: #000; }
    .inmersivo .sim-cabecera, .inmersivo .sim-contexto, .inmersivo .sim-nav, .inmersivo .sim-pie { display: none; }
    .inmersivo .sim-cuerpo { display: block; padding: 0; width: 100%; }
    .inmersivo .escena { width: min(100vw, calc(100vh * 16 / 9)); border-radius: 0; box-shadow: none; }
    .inmersivo .sim-panel { position: fixed; z-index: 6; top: 72px; right: 10.5rem; width: min(24rem, 40vw); max-height: calc(100vh - 160px); }
    .inmersivo.sin-panel .sim-panel { display: none; }
    /* < 1200 px: una sola columna; el panel de investigación va debajo del visor. */
    @media (max-width: 1199px) {
      .sim-cuerpo, .sin-panel .sim-cuerpo { grid-template-columns: minmax(0, 1fr); }
      .sim-panel { max-height: none; }
    }
    @media (max-width: 640px) {
      .sim-cabecera, .sim-contexto, .sim-pie { padding-inline: var(--sim-espacio-3); }
      .sim-cuerpo { padding-inline: var(--sim-espacio-3); }
      .lema { display: none; }
      .escena { overflow: visible; border-radius: var(--sim-radio-l); }
      .sim-pie { flex-wrap: wrap; position: static; }
      .pie-centro { order: -1; flex-basis: 100%; }
      .escena:has(app-bienvenida-mundo24) .visor { display: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      button { transition: none; }
    }
  `,
})
export class SimuladorUnrealPage {
  private readonly router = inject(Router);
  readonly contextoAcademico = inject(ContextoAcademicoUnreal);
  readonly tituloAcademico = this.contextoAcademico.actual()?.tituloCaso;
  /** CB-05A: vista previa docente de un caso guardado en M3 (sin intento académico). */
  private readonly vistaPrevia = inject(VistaPreviaDocenteUnreal);
  private readonly casosApi = inject(CasosM3Api);
  /** CB-07: narrativa fijada en el intento del estudiante (M5, cookie DD-02 B). */
  private readonly portalApi = inject(PortalEstudianteApi);
  readonly esVistaPrevia = this.vistaPrevia.actual() !== null;
  /** FE-UX-09 (DC-MVP-09-R07-IMP): intento académico del estudiante; no se le presenta como demostración. */
  readonly esRecorridoAcademico = !this.esVistaPrevia && this.contextoAcademico.actual() !== null;
  /** Personajes del caso tal como los devolvió M3 en esta conexión. */
  readonly personajesCaso = signal<readonly string[]>([]);
  /** Hay un caso que aplicar (vista previa docente o intento del estudiante); sin él, es la demostración. */
  readonly casoAplicable = this.esVistaPrevia || this.esRecorridoAcademico;
  readonly modo = this.esVistaPrevia
    ? 'Vista previa docente'
    : this.esRecorridoAcademico
      ? 'Recorrido de tu caso'
      : 'Recorrido de demostración';
  readonly libreta = inject(LibretaStore);
  /** DC-FE-SIM-UX-02 · zona E: sección visible del panel de investigación y si está desplegado. */
  readonly seccion = signal<SeccionPanel>('recorrido');
  readonly panelAbierto = signal(true);
  readonly tituloSeccion = computed(() => TITULO_SECCION[this.seccion()]);
  mostrar(seccion: SeccionPanel): void {
    this.seccion.set(seccion);
    this.panelAbierto.set(true);
    if (seccion === 'caso') this.cargarGuionExpediente();
  }
  volverAlPortal(): void {
    this.confirmando.set(null);
    this.salirDePantallaCompleta();
    this.cancelarReconexion();
    this.limpiar();
    this.contextoAcademico.actual.set(null);
    if (this.esVistaPrevia) {
      this.vistaPrevia.actual.set(null);
      this.vistaPrevia.aplicado = null;
      void this.router.navigate(['/dashboard']);
      return;
    }
    void this.router.navigate(['/estudiante/portal']);
  }

  readonly hospital = inject(HospitalUnreal);
  readonly asignacion = inject(SESION_VISUAL_UNREAL);
  /** DC-SIM-UX-03-R1 · reloj del intento compartido con el portal (OBS-03.2) y fase persistida (P2). */
  readonly reloj = inject(RelojIntento);
  readonly faseIntento = signal<'SIN_FASES' | 'EXPLORACION' | 'CUESTIONARIO' | null>(null);
  /** Guion del caso para el expediente (OBS-05): P1 en el intento del estudiante, M3 en la vista previa. */
  readonly guionCaso = signal<GuionM3 | null>(null);
  readonly cargandoGuion = signal(false);
  private readonly raiz = viewChild.required<ElementRef<HTMLDivElement>>('raiz');
  /** OBS-04.1: modo inmersivo = el mismo contenedor de la página en pantalla completa (mismo reproductor y conexión). */
  readonly pantallaCompleta = signal(false);
  /** AJ-02: el navegador rechazó la pantalla completa; se sigue en el modo académico con la conexión intacta. */
  readonly avisoPantalla = signal<string | null>(null);
  readonly confirmando = signal<'finalizar' | 'salir' | null>(null);
  readonly finalizando = signal(false);
  readonly errorFinalizar = signal<string | null>(null);
  /** OBS-04.7: R2 desde el simulador solo en exploración, con el intento en curso y dentro de su límite. */
  readonly puedeFinalizar = computed(
    () => this.esRecorridoAcademico && this.faseIntento() === 'EXPLORACION' && !this.reloj.vencido(),
  );
  /** OBS-04.8: lo que pasa al salir, sin afirmar persistencias que no existen. */
  readonly avisoSalida: readonly string[] = [
    'Salir del simulador no finaliza tu intento: podrás retomarlo desde el portal.',
    'El tiempo del intento sigue corriendo según su límite.',
    'El progreso de esta visita (conversaciones, libreta y notas de esta página) no se guarda en el servidor y se perderá; al volver, la ciudad empieza de nuevo.',
  ];
  private readonly fabrica = inject(FABRICA_REPRODUCTOR_UNREAL);
  private readonly cargarEsquemas = inject(CARGAR_ESQUEMAS_UNREAL);
  private readonly zona = inject(NgZone);
  private readonly visor = viewChild.required<ElementRef<HTMLDivElement>>('visor');
  readonly estado = signal('Sin conexión al simulador 3D.');
  readonly error = signal<string | null>(null);
  readonly ocupado = signal(false);
  readonly sesionIniciada = signal(false);
  readonly videoReproduciendo = signal(false);
  readonly conectado = computed(() => this.sesionIniciada() && this.videoReproduciendo());
  readonly requiereReproduccion = signal(false);
  readonly foco = signal(false);
  readonly ubicacion = signal('Sin ubicación confirmada');
  /** G4-V11 / FE-UX-09: avisos del visor (sustituyen a los mensajes de depuración de Unreal). */
  readonly avisoInteraccion = computed(() => this.hospital.aviso(this.conectado()));
  /** Reintento automático en curso (esperando o conectando), o null si la conexión depende del botón. */
  readonly reintento = signal<{ readonly intento: number; readonly total: number } | null>(null);
  readonly avisoConexion = computed(() => avisoConexion({
    conectado: this.conectado(),
    conectando: this.ocupado(),
    reconectando: this.hospital.ultimaZona() !== null,
    fallo: this.error() !== null,
    reintento: this.reintento(),
  }));
  /**
   * DC-FE-SIM-UX-02 · zona A: estado de la conexión tal como lo conoce la página (sin progreso simulado).
   */
  readonly estadoConexion = computed<{ readonly tipo: 'conectada' | 'progreso' | 'problema' | 'inactiva'; readonly texto: string }>(() => {
    const reintento = this.reintento();
    if (this.conectado()) return { tipo: 'conectada', texto: 'Ciudad conectada' };
    if (reintento) return { tipo: 'progreso', texto: `Reconectando (${reintento.intento} de ${reintento.total})` };
    if (this.ocupado()) return { tipo: 'progreso', texto: 'Conectando…' };
    if (this.error()) return { tipo: 'problema', texto: 'Conexión no confirmada' };
    return { tipo: 'inactiva', texto: this.asignacion ? 'Sin conexión' : 'No disponible' };
  });
  /**
   * Con un caso que aplicar, los lugares y el contador solo valen tras `caso.configurar` (zonas habilitadas
   * confirmadas). Antes se habrían mostrado los interiores de la demostración.
   */
  readonly recorridoListo = computed(() => !this.casoAplicable || this.hospital.zonasHabilitadas() !== null);
  readonly destinos = [
    ...CORRESPONDENCIA_MUNDO_UNREAL.map((entrada) => ({
      zonaId: entrada.zonaId,
      nombre: `Caminar a ${nombreEdificio(entrada.zonaId) ?? entrada.zonaId}`,
    })),
    { zonaId: PLAZA_UNREAL.zonaId, nombre: 'Caminar a Plaza Central' },
  ];
  /**
   * FE-UX-09 (DC-MVP-09-R07-IMP): con un caso aplicado solo se ofrecen los edificios habilitados y la plaza. Antes se
   * ofrecía caminar a un edificio excluido, que al llegar solo mostraba «no forma parte de tu investigación».
   * Sin caso (demostración) siguen todos.
   */
  readonly destinosDisponibles = computed(() => {
    const habilitadas = this.hospital.zonasHabilitadas();
    return habilitadas === null
      ? this.destinos
      : this.destinos.filter((d) => d.zonaId === PLAZA_UNREAL.zonaId || habilitadas.has(d.zonaId));
  });
  private reproductor: ReproductorUnreal | null = null;
  private puente: PuenteUnreal | null = null;
  private cancelacion: AbortController | null = null;
  private generacion = 0;
  private iniciandoSesion = false;
  private espera: ReturnType<typeof setTimeout> | null = null;
  private contenedorReproductor: HTMLDivElement | null = null;
  private readonly retardosReconexion = inject(RETARDOS_RECONEXION_UNREAL);
  private intentosReconexion = 0;
  private temporizadorReconexion: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // DC-SIM-REVISION-FINAL-01 (RV-11.3): el estado del recorrido (HospitalUnreal) es de esta página. Un contexto
    // visual solo se reutiliza mientras esta misma página conserve lo que `estado.restaurar` reproduce; al volver a
    // entrar desde el portal (instancia nueva) se abre uno nuevo y MUNDO-24 reinicia la escena, como al recargar.
    this.contextoAcademico.aplicado = null;
    this.vistaPrevia.aplicado = null;
    effect(() => {
      // Leer las señales también antes de crear el reproductor: el encadenamiento
      // opcional omite sus argumentos cuando todavía no existe y pierde la suscripción.
      const permitir = this.conectado() && this.foco() && !this.hospital.ocupado();
      this.reproductor?.permitirEntrada(permitir);
    });
    const alCambiarPantalla = () => {
      const activa = document.fullscreenElement === this.raiz().nativeElement;
      if (activa === this.pantallaCompleta()) return;
      this.zona.run(() => {
        this.pantallaCompleta.set(activa);
        // Al entrar, el vídeo queda libre; al salir vuelve el panel. La conexión, el intento y el progreso no cambian.
        this.panelAbierto.set(!activa);
        if (this.conectado()) setTimeout(() => this.enfocarVisor());
      });
    };
    document.addEventListener('fullscreenchange', alCambiarPantalla);
    const academico = this.contextoAcademico.actual();
    if (this.esRecorridoAcademico && academico) this.cargarIntento(academico.idIntento);
    // Al llegar al límite se vuelve a preguntar al servidor: el reloj del navegador nunca decide.
    let sincronizado = false;
    effect(() => {
      if (!this.reloj.vencido() || sincronizado || !academico) return;
      sincronizado = true;
      untracked(() => this.leerFase(academico.idIntento));
    });
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('fullscreenchange', alCambiarPantalla);
      this.cancelarReconexion();
      this.limpiar();
    });
  }

  /** P2 del intento: fase y límite para el reloj. Solo lectura. */
  private cargarIntento(idIntento: string): void {
    this.leerFase(idIntento);
  }

  /**
   * OBS-05: el expediente usa el guion ya cargado al configurar el caso; si se abre antes de conectar, lo pide una vez
   * a P1 (el mismo documento fijado en el intento). En la vista previa llega al conectar (M3).
   */
  private cargarGuionExpediente(): void {
    const academico = this.contextoAcademico.actual();
    if (!this.esRecorridoAcademico || !academico || this.guionCaso() || this.cargandoGuion()) return;
    this.cargandoGuion.set(true);
    this.portalApi.narrativa(academico.idIntento).subscribe({
      next: (n) => {
        if (!this.guionCaso()) this.guionCaso.set(n.definicion);
        this.cargandoGuion.set(false);
      },
      error: () => this.cargandoGuion.set(false),
    });
  }

  private leerFase(idIntento: string): void {
    this.portalApi.fase(idIntento).subscribe({
      next: (f) => {
        this.faseIntento.set(f.estadoIntento === 'EnCurso' ? f.fase : null);
        if (f.estadoIntento === 'EnCurso')
          this.reloj.registrar(f.idIntento, f.limiteTemporal, f.ahoraServidor, f.fechaInicioExploracion);
      },
      error: () => this.faseIntento.set(null),
    });
  }

  alternarPantallaCompleta(): void {
    if (this.pantallaCompleta()) return this.salirDePantallaCompleta();
    const raiz = this.raiz().nativeElement;
    if (typeof raiz.requestFullscreen !== 'function') {
      this.avisoPantalla.set('Este navegador no permite la pantalla completa; sigues en el modo académico.');
      return;
    }
    // Se llama de forma síncrona dentro del clic: la activación del usuario sigue vigente.
    raiz.requestFullscreen().then(
      () => this.avisoPantalla.set(null),
      () => this.avisoPantalla.set('El navegador no permitió la pantalla completa; sigues en el modo académico. Puedes activarla con «Pantalla completa».'),
    );
  }

  /** La solicitud ocurre dentro del clic (gesto del usuario); si el navegador la rechaza, se conecta igual. */
  conectarInmersivo(): Promise<void> {
    if (!this.pantallaCompleta()) this.alternarPantallaCompleta();
    return this.conectar();
  }

  private salirDePantallaCompleta(): void {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }

  herramientaInmersiva(seccion: HerramientaInmersiva): void {
    if (this.panelAbierto() && this.seccion() === seccion) this.panelAbierto.set(false);
    else this.mostrar(seccion);
  }

  pedirFinalizar(): void {
    if (!this.puedeFinalizar()) return;
    this.errorFinalizar.set(null);
    this.confirmando.set('finalizar');
  }

  pedirVolver(): void {
    if (this.esRecorridoAcademico && this.asignacion) this.confirmando.set('salir');
    else this.volverAlPortal();
  }

  cancelarConfirmacion(): void {
    if (this.finalizando()) return;
    this.confirmando.set(null);
    if (this.conectado()) setTimeout(() => this.enfocarVisor());
  }

  /**
   * OBS-04.7 · R2 con la operación existente (P3 POST .../cuestionario, atómica e idempotente en M5). Al confirmarse,
   * el portal reanuda ese mismo intento (no crea otro) y muestra el cuestionario. Si M5 lo rechaza (p. ej.
   * LIMITE_TEMPORAL_VENCIDO), se informa el motivo real y el estudiante sigue en el simulador.
   */
  finalizarInvestigacion(): void {
    const contexto = this.contextoAcademico.actual();
    if (!contexto || this.finalizando()) return;
    this.finalizando.set(true);
    this.errorFinalizar.set(null);
    this.portalApi.iniciarCuestionario(contexto.idIntento).subscribe({
      next: () => {
        this.finalizando.set(false);
        this.confirmando.set(null);
        this.salirDePantallaCompleta();
        this.cancelarReconexion();
        this.limpiar();
        this.contextoAcademico.actual.set(null);
        void this.router.navigate(['/estudiante/portal'], { state: { reanudarSesion: contexto.idSesion } });
      },
      error: (e: unknown) => {
        this.finalizando.set(false);
        this.errorFinalizar.set(mensajePortal(e));
        this.leerFase(contexto.idIntento);
      },
    });
  }

  /** Conexión pedida por la persona (botón). Anula cualquier reintento automático pendiente. */
  conectar(): Promise<void> {
    if (!this.asignacion || this.ocupado() || this.conectado()) return Promise.resolve();
    this.cancelarReconexion();
    return this.abrirConexion();
  }

  private async abrirConexion(): Promise<void> {
    if (!this.asignacion || this.ocupado() || this.conectado()) return;
    this.limpiar();
    const generacion = this.generacion;
    const vigente = () => generacion === this.generacion;
    this.error.set(null);
    this.ocupado.set(true);
    this.estado.set('Conectando con la ciudad 3D…');
    const cancelacion = (this.cancelacion = new AbortController());
    try {
      validarSesionVisual(this.asignacion);
      const esquemas = await this.cargarEsquemas(cancelacion.signal);
      if (!vigente()) return;
      const contenedor = document.createElement('div');
      contenedor.style.width = '100%';
      contenedor.style.height = '100%';
      this.visor().nativeElement.replaceChildren(contenedor);
      this.contenedorReproductor = contenedor;
      const reproductor = await this.fabrica(contenedor, this.asignacion, (evento) => {
        if (!vigente()) return;
        this.zona.run(() => {
          if (evento === 'desconectado') {
            // Solo se reintenta solo un recorrido que ya estaba confirmado (o un reintento en curso).
            const recuperable = this.sesionIniciada() || this.reintento() !== null;
            this.limpiar();
            if (recuperable) return void this.programarReconexion();
            this.estado.set(
              'Se perdió la conexión. Vuelve a conectar para continuar la prueba visual.',
            );
          } else if (evento === 'video-listo') {
            this.videoReproduciendo.set(true);
            this.actualizarEstado();
          } else if (evento === 'reproduccion-requerida') {
            this.requiereReproduccion.set(true);
          } else {
            this.estado.set('Canal abierto. Esperando que el mundo confirme su disponibilidad…');
          }
        });
      });
      if (!vigente()) {
        reproductor.cerrar();
        return;
      }
      this.reproductor = reproductor;
      this.puente = new PuenteUnreal(reproductor.transporte, esquemas, {
        sesion: this.asignacion.sesion,
      });
      // CB-05A: Unreal etiqueta todos sus mensajes (mundo.listo y acks incluidos) con el contexto vigente. Al
      // reconectar la vista previa, el puente nuevo arranca en ese contexto para no descartarlos como ajenos.
      const aplicado = this.fuenteDelCaso()?.aplicado();
      if (aplicado) this.puente.fijarContexto(aplicado.contexto);
      this.hospital.vincular(this.puente, this.asignacion);
      this.puente.suscribir((mensaje) => {
        if (vigente())
          this.zona.run(() => {
            void this.procesar(mensaje, generacion);
          });
      });
      this.espera = setTimeout(() => {
        if (!vigente() || this.conectado()) return;
        this.zona.run(() => {
          this.limpiar();
          if (this.reintento() !== null) return void this.programarReconexion();
          this.error.set(
            'No se pudo confirmar la ciudad y su conexión. Intenta conectar de nuevo.',
          );
          this.estado.set('Conexión no confirmada.');
        });
      }, 20000);
      reproductor.conectar();
    } catch {
      if (!vigente()) return;
      this.limpiar();
      if (this.reintento() !== null) return void this.programarReconexion();
      this.error.set(
        'No fue posible abrir el simulador. Revisa la asignación del servidor y vuelve a intentar.',
      );
      this.estado.set('Conexión no confirmada.');
    }
  }

  async caminarA(zonaId: string): Promise<void> {
    if (
      !this.conectado() ||
      !this.puente ||
      this.hospital.ocupado() ||
      this.hospital.enInterior() ||
      !this.destinos.some((destino) => destino.zonaId === zonaId)
    )
      return;
    const generacion = this.generacion;
    try {
      await this.puente.enviar('avatar.irA', { zoneId: zonaId });
      if (generacion === this.generacion) {
        this.estado.set(DESTINO_ACEPTADO);
        // Un rechazo anterior del movimiento ya no aplica: no dejar la alerta vieja visible.
        if (this.error() === ERROR_MOVIMIENTO) this.error.set(null);
      }
    } catch {
      if (generacion === this.generacion) this.error.set(ERROR_MOVIMIENTO);
    }
  }

  reproducir(): void {
    this.reproductor?.reproducir();
  }

  /** FE-UX-09: tras cerrar una conversación el foco vuelve al visor para seguir caminando con el teclado. */
  enfocarVisor(): void {
    if (this.conectado()) this.visor().nativeElement.focus();
  }

  desconectar(): void {
    this.cancelarReconexion();
    this.limpiar();
    this.estado.set('Desconectado del simulador 3D.');
  }

  private async procesar(mensaje: Mensaje, generacion: number): Promise<void> {
    if (mensaje.tipo === 'mundo.listo' && !this.iniciandoSesion && !this.sesionIniciada()) {
      this.iniciandoSesion = true;
      try {
        await this.puente!.enviar('sesion.iniciar', {
          casoId: this.asignacion!.casoId,
          preferencias: {
            reducirMovimiento: matchMedia('(prefers-reduced-motion: reduce)').matches,
            invertirCamara: false,
          },
        });
        if (generacion !== this.generacion) return;
        let restaurar = true;
        if (this.fuenteDelCaso()) {
          const configuracion = await this.configurarCaso(generacion);
          if (configuracion === null) return;
          restaurar = configuracion === 'mismo-contexto';
        }
        if (restaurar && this.hospital.ultimaZona())
          this.estado.set('Recuperando el recorrido en el último acceso confirmado…');
        const zonaRestaurada = restaurar ? await this.hospital.restaurarEstadoVisual() : null;
        if (generacion !== this.generacion) return;
        if (zonaRestaurada) {
          const edificio = nombreEdificio(zonaRestaurada);
          this.ubicacion.set(edificio ? `Acceso recuperado: ${edificio}` : 'Plaza Central recuperada');
        }
        this.sesionIniciada.set(true);
        this.actualizarEstado();
      } catch {
        if (generacion !== this.generacion) return;
        this.limpiar();
        if (this.reintento() !== null) return void this.programarReconexion();
        this.estado.set('La sesión visual no fue confirmada.');
        this.error.set(
          'El mundo no confirmó el inicio o la recuperación del recorrido. El progreso de esta página se conserva; vuelve a conectar.',
        );
      }
      return;
    }
    if (!this.sesionIniciada()) return;
    if (mensaje.tipo === 'zona.entro' && this.hospital.espacio() === 'exterior') {
      const zonaId = mensaje.datos['zoneId'] as string;
      const edificio = edificioPorZonaUnreal(zonaId) ? nombreEdificio(zonaId) : null;
      if (edificio) this.confirmarUbicacion(`Entrada de ${edificio}`);
      else if (zonaId === PLAZA_UNREAL.zonaId) this.confirmarUbicacion('Plaza Central');
    } else if (mensaje.tipo === 'zona.salio' && this.hospital.espacio() === 'exterior') {
      this.ubicacion.set('En recorrido');
      // La barra inferior no conserva una ubicación que ya no es la actual.
      if (this.estado().startsWith('Ubicación confirmada:')) this.estado.set('En recorrido por la ciudad.');
    }
    const interiorAnterior = this.hospital.edificioActivo();
    const estabaEnInterior = this.hospital.enInterior();
    await this.hospital.procesar(mensaje);
    if (generacion !== this.generacion) return;
    const interiorActual = this.hospital.edificioActivo();
    if (
      mensaje.tipo === 'edificio.entro' &&
      interiorActual &&
      this.hospital.enInterior() &&
      mensaje.datos['zoneId'] === interiorActual.zonaId
    ) {
      this.confirmarUbicacion(`Interior: ${interiorActual.nombre}`);
    } else if (
      mensaje.tipo === 'edificio.salio' &&
      interiorAnterior &&
      estabaEnInterior &&
      !this.hospital.enInterior() &&
      mensaje.datos['zoneId'] === interiorAnterior.zonaId
    ) {
      this.confirmarUbicacion(`Exterior: ${interiorAnterior.nombre}`);
    }
  }

  /**
   * DC-FE-SIM-UX-02: la ubicación confirmada por Unreal cierra el aviso «Destino aceptado…» de la barra inferior, que
   * antes quedaba visible aunque el avatar ya hubiera llegado o entrado en un edificio.
   */
  private confirmarUbicacion(texto: string): void {
    this.ubicacion.set(texto);
    const estado = this.estado();
    if (estado === DESTINO_ACEPTADO || estado.startsWith('Ubicación confirmada:')) this.estado.set(`Ubicación confirmada: ${texto}.`);
  }

  /**
   * De dónde sale el caso de esta conexión (CB-05A y CB-07). Docente: el borrador de M3 con su sesión de personal
   * (vista previa, sin intento). Estudiante: la narrativa **fijada en su intento** por M5, con su cookie. Fuera de esos
   * dos contextos no hay caso que aplicar. Nunca se recurre a los guiones de demostración.
   */
  private fuenteDelCaso(): {
    cargar: () => Promise<GuionM3>;
    aplicado: () => { huella: string; contexto: string } | null;
    recordar: (huella: string, contexto: string) => void;
  } | null {
    const previa = this.vistaPrevia.actual();
    if (previa) {
      const idCaso = previa.idCaso;
      return {
        cargar: async () => {
          const narrativa = await firstValueFrom(this.casosApi.narrativa(idCaso));
          const guardado = narrativa.borrador ?? narrativa.publicado;
          if (!guardado) throw new Error('El caso no tiene narrativa');
          return guardado.definicion as unknown as GuionM3;
        },
        aplicado: () => (this.vistaPrevia.aplicado?.idCaso === idCaso ? this.vistaPrevia.aplicado : null),
        recordar: (huella, contexto) => (this.vistaPrevia.aplicado = { idCaso, huella, contexto }),
      };
    }
    const academico = this.contextoAcademico.actual();
    if (academico) {
      const idIntento = academico.idIntento;
      return {
        cargar: async () => (await firstValueFrom(this.portalApi.narrativa(idIntento))).definicion,
        aplicado: () => (this.contextoAcademico.aplicado?.idIntento === idIntento ? this.contextoAcademico.aplicado : null),
        recordar: (huella, contexto) => (this.contextoAcademico.aplicado = { idIntento, huella, contexto }),
      };
    }
    return null;
  }

  /**
   * CB-05A/CB-07 (PROPUESTA-CASO-CONFIGURAR §6): en cada conexión vuelve a pedir la narrativa al servidor, deriva
   * `caso.configurar` y lo envía con su contexto visual. Los diálogos son los del servidor; si algo falla no se usan
   * guiones de demostración. Devuelve si Unreal conserva el contexto anterior (reconexión: hay que restaurar) o abre
   * uno nuevo, o null si la configuración no se aplicó.
   */
  private async configurarCaso(generacion: number): Promise<'mismo-contexto' | 'contexto-nuevo' | null> {
    const fuente = this.fuenteDelCaso();
    const puente = this.puente;
    this.hospital.usarGuionesDelCaso(new Map()); // nada conversa hasta tener el caso del servidor
    this.hospital.zonasHabilitadas.set(new Set()); // ni se ofrece ninguna entrada
    try {
      if (!fuente || !puente) throw new Error('Sin caso');
      this.estado.set('Cargando el caso guardado en el servidor…');
      const [guion, catalogo] = await Promise.all([fuente.cargar(), cargarCatalogoVisual()]);
      if (generacion !== this.generacion) return null;
      this.guionCaso.set(guion);
      const previo = fuente.aplicado();
      let datos = await derivarCasoConfigurar(guion, catalogo, previo?.contexto ?? nuevoContextoVisual());
      if (previo && previo.huella !== datos.huella) datos = { ...datos, idContextoVisual: nuevoContextoVisual() };
      const guiones = new Map<string, GuionNarrativo>();
      for (const puesto of catalogo.catalogo.puestos) {
        const g = guionMotorParaPuesto(guion, puesto.clave, puesto.edificio);
        if (g) guiones.set(puesto.npcId, g);
      }
      this.estado.set('Aplicando el caso en la ciudad 3D…');
      puente.fijarContexto(datos.idContextoVisual);
      await puente.enviar('caso.configurar', { ...datos });
      if (generacion !== this.generacion) return null;
      const mismo = previo?.contexto === datos.idContextoVisual;
      fuente.recordar(datos.huella, datos.idContextoVisual);
      this.hospital.usarGuionesDelCaso(guiones);
      this.hospital.zonasHabilitadas.set(new Set(datos.edificiosHabilitados));
      this.personajesCaso.set((guion.personajes ?? []).filter((p) => p.recursoVisual).map((p) => p.nombre));
      return mismo ? 'mismo-contexto' : 'contexto-nuevo';
    } catch {
      if (generacion !== this.generacion) return null;
      // Respuesta del servidor sobre el caso, no un corte de red: no se reintenta.
      this.cancelarReconexion();
      this.limpiar();
      this.estado.set('El caso no se aplicó en la ciudad 3D.');
      this.error.set(
        this.esVistaPrevia
          ? 'No se pudo cargar o aplicar el caso guardado. Comprueba que el caso tenga edificios y personajes guardados y vuelve a conectar.'
          : 'La narrativa de tu intento no está disponible o no es compatible con la ciudad 3D. Vuelve al portal; tu progreso académico lo conserva el servidor.',
      );
      return null;
    }
  }

  /**
   * Tras `limpiar()`: programa el siguiente reintento automático si quedan. Devuelve false cuando se agotaron; en
   * ese caso deja el aviso para reconectar a mano (el progreso de la página se conserva).
   */
  private programarReconexion(): boolean {
    const total = this.retardosReconexion.length;
    const indice = this.intentosReconexion;
    if (indice >= total) {
      this.cancelarReconexion();
      this.estado.set('Conexión no recuperada.');
      this.error.set(
        `No se pudo recuperar la conexión tras ${total} intentos automáticos. Tu progreso en esta página se conserva; pulsa «Reconectar y recuperar recorrido».`,
      );
      return false;
    }
    this.intentosReconexion = indice + 1;
    this.reintento.set({ intento: indice + 1, total });
    this.error.set(null);
    this.estado.set(`Se perdió la conexión. Reintento automático ${indice + 1} de ${total}…`);
    this.temporizadorReconexion = this.zona.runOutsideAngular(() =>
      setTimeout(() => {
        this.temporizadorReconexion = null;
        this.zona.run(() => void this.abrirConexion());
      }, this.retardosReconexion[indice]),
    );
    return true;
  }

  private cancelarReconexion(): void {
    if (this.temporizadorReconexion) clearTimeout(this.temporizadorReconexion);
    this.temporizadorReconexion = null;
    this.intentosReconexion = 0;
    this.reintento.set(null);
  }

  private actualizarEstado(): void {
    if (this.conectado()) {
      this.ocupado.set(false);
      this.requiereReproduccion.set(false);
      if (this.espera) clearTimeout(this.espera);
      this.espera = null;
      const recuperada = this.reintento() !== null;
      this.cancelarReconexion();
      this.estado.set(
        recuperada
          ? 'Conexión recuperada. Sesión visual confirmada.'
          : 'Ciudad 3D conectada. Sesión visual confirmada.',
      );
    } else if (this.sesionIniciada())
      this.estado.set('Sesión visual confirmada. Esperando reproducción de la ciudad…');
  }

  private limpiar(): void {
    this.generacion++;
    this.hospital.desvincular();
    this.cancelacion?.abort();
    this.cancelacion = null;
    if (this.espera) clearTimeout(this.espera);
    this.espera = null;
    this.puente?.destruir();
    this.puente = null;
    this.reproductor?.cerrar();
    this.reproductor = null;
    this.contenedorReproductor?.remove();
    this.contenedorReproductor = null;
    this.ocupado.set(false);
    this.sesionIniciada.set(false);
    this.videoReproduciendo.set(false);
    this.requiereReproduccion.set(false);
    this.ubicacion.set('Sin ubicación confirmada');
    this.iniciandoSesion = false;
  }
}
