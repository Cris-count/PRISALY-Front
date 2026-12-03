import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { switchMap } from 'rxjs';
import type { GuionM3 } from '../simulador/narrativa/adaptador-guion-m3';
import {
  CatalogoCargado,
  SeleccionCaso,
  capacidadEfectiva,
  cargarCatalogoVisual,
  construirGuion,
  seleccionDesdeGuion,
  validarSeleccion,
} from '../simulador/unreal/caso-visual';
import { aFalloAcademico, detalleTecnico, mensajeFallo } from './academico-http';
import {
  CasosM3Api,
  ErrorGuion,
  GuionGuardado,
  NarrativaDocente,
  erroresGuion,
} from './casos-m3.api';

type Personaje = { nombre: string; rol: string; dialogo: string };
type EstadoEtapa = 'completa' | 'pendiente' | 'bloqueada';
/**
 * DC-CIERRE-DOCENTE-03: parte del constructor que se muestra. `completo` conserva la vista de una sola página; las
 * demás corresponden a las etapas del constructor docente y comparten el mismo estado (la misma instancia).
 */
export type VistaConstructorVisual =
  'completo' | 'escenarios' | 'personajes' | 'dialogos' | 'vista-previa';
interface Etapa {
  readonly numero: number;
  readonly titulo: string;
  readonly estado: EstadoEtapa;
  readonly detalle: string;
}

const TEXTO_ESTADO: Record<EstadoEtapa, string> = {
  completa: 'Completa',
  pendiente: 'Pendiente',
  bloqueada: 'Bloqueada',
};
/** Intervenciones de un diálogo: cada párrafo separado por una línea en blanco (igual que `construirGuion`). */
export const contarIntervenciones = (dialogo: string) =>
  dialogo
    .split(/\n\s*\n/)
    .map((t) => t.trim())
    .filter(Boolean).length;

/**
 * CB-05A · FE-UX-06. Constructor docente del caso visual por etapas: información del caso (panel superior), edificios,
 * personajes, narrativa (nombre y rol), diálogos, revisión y vista previa en MUNDO-24. Usa solo el catálogo canónico
 * (no amplía puestos). Guarda el guion prisaly-guion-1 en M3 (`PUT …/narrativa`) y lo vuelve a leer: lo que se muestra
 * como guardado y lo que usa la vista previa es siempre la versión del servidor. Con cambios sin guardar la vista previa
 * queda bloqueada, porque mostraría la versión anterior.
 *
 * DC-DIA-INTEGRACION-03: «Publicar guion» (`POST …/narrativa/publicar`) convierte el borrador guardado en la versión que
 * M5 fija en los intentos iniciados después. Tras publicar, M3 deja `borrador: null`; el editor muestra entonces la
 * versión publicada. Una vez programada una sesión del caso, M3 bloquea guardar y publicar (`CONTENIDO_BLOQUEADO`).
 */
@Component({
  selector: 'app-constructor-caso-visual',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    './panel-academico.css',
    './panel-academico-tablas.css',
    './constructor-caso-visual.css',
  ],
  template: `
    <section
      class="constructor"
      aria-labelledby="constructor-visual-titulo"
      data-prueba="constructor-visual"
    >
      <header class="constructor-cabecera">
        <div>
          <h3 id="constructor-visual-titulo">{{ tituloVista[vista()] }}</h3>
          <p class="etiqueta-real">{{ ayudaVista[vista()] }}</p>
        </div>
        <p
          class="estado-guardado"
          [attr.data-estado]="estadoGuardado().clave"
          data-prueba="estado-guardado"
        >
          <span class="punto" aria-hidden="true"></span>{{ estadoGuardado().texto }}
        </p>
      </header>

      @if (vista() === 'completo') {
        <ol class="etapas" aria-label="Etapas del constructor" data-prueba="etapas">
          @for (e of etapas(); track e.numero) {
            <li class="etapa" [attr.data-estado]="e.estado">
              <span class="etapa-numero" aria-hidden="true">{{
                e.estado === 'completa' ? '✓' : e.numero
              }}</span>
              <span class="etapa-texto"
                ><strong>{{ e.numero }}. {{ e.titulo }}</strong
                ><small>{{ textoEstado[e.estado] }} · {{ e.detalle }}</small></span
              >
            </li>
          }
        </ol>
      }

      @if (noDisponible()) {
        <p class="mensaje" role="status" data-prueba="diseno-no-disponible">
          El diseño del caso en la ciudad 3D no está disponible en este servidor: no está habilitado
          en este entorno o el caso no admite diseño 3D. Puedes consultar las opciones, pero no se
          guardarán ni abrirán en la vista previa.
        </p>
      }
      @if (aviso(); as a) {
        <p
          class="mensaje"
          [class.error]="a.tipo === 'error'"
          [class.exito]="a.tipo === 'exito'"
          [attr.role]="a.tipo === 'error' ? 'alert' : 'status'"
        >
          {{ a.texto }}
          @if (a.detalle) {
            <small class="detalle-tecnico">Detalle técnico: {{ a.detalle }}</small>
          }
        </p>
      }
      @if (catalogo(); as cat) {
        @if (muestra('escenarios')) {
          <fieldset class="etapa-bloque">
            <legend>
              {{ vista() === 'completo' ? '2. Edificios' : 'Edificios de la ciudad 3D' }}
            </legend>
            <div class="tarjetas-edificio">
              @for (e of cat.catalogo.edificios; track e.clave) {
                <label
                  class="tarjeta-edificio"
                  [class.seleccionada]="edificios().includes(e.clave)"
                >
                  <input
                    type="checkbox"
                    [checked]="edificios().includes(e.clave)"
                    (change)="alternarEdificio(e.clave)"
                    [disabled]="bloqueado()"
                    [attr.data-prueba]="'edificio-' + e.zoneId"
                  />
                  <span class="tarjeta-edificio-texto">
                    <strong>{{ e.nombre }}</strong>
                    <small
                      >{{ ocupacion(e.clave) }} de {{ capacidad(e.clave) }}
                      {{ capacidad(e.clave) === 1 ? 'puesto' : 'puestos' }} en uso</small
                    >
                    <small class="estado-texto">{{
                      edificios().includes(e.clave) ? 'Incluido en el caso' : 'Cerrado en este caso'
                    }}</small>
                  </span>
                </label>
              }
            </div>
          </fieldset>
        }

        @if (muestra('personajes') || muestra('dialogos')) {
          @if (edificios().length === 0) {
            <p class="mensaje" data-prueba="sin-edificios">
              Primero elige al menos un edificio en «Escenarios».
            </p>
          } @else if (vista() === 'dialogos' && seleccion().personajes.length === 0) {
            <p class="mensaje" data-prueba="sin-personajes">
              Primero elige los personajes en «Personajes».
            </p>
          }
          @for (e of cat.catalogo.edificios; track e.clave) {
            @if (
              edificios().includes(e.clave) && (vista() !== 'dialogos' || ocupacion(e.clave) > 0)
            ) {
              <fieldset class="etapa-bloque">
                <legend>
                  {{ vista() === 'completo' ? '3–5. Personajes y diálogos · ' : '' }}{{ e.nombre }}
                </legend>
                @for (p of puestosDe(e.clave); track p.clave) {
                  @if (vista() !== 'dialogos' || personajes()[p.clave]) {
                    <div class="puesto" [class.seleccionado]="!!personajes()[p.clave]">
                      @if (vista() !== 'dialogos') {
                        <label class="opcion">
                          <input
                            type="checkbox"
                            [checked]="!!personajes()[p.clave]"
                            (change)="alternarPuesto(p.clave)"
                            [disabled]="bloqueado()"
                            [attr.data-prueba]="'puesto-' + p.npcId"
                          />
                          <span
                            ><strong>{{ modelos[p.modelo] ?? p.modelo }}</strong>
                            <small>{{
                              personajes()[p.clave] ? 'Participa en el caso' : 'Disponible'
                            }}</small></span
                          >
                        </label>
                      } @else {
                        <p class="opcion">
                          <strong>{{ personajes()[p.clave]?.nombre || 'Sin nombre' }}</strong>
                          <small>
                            · {{ modelos[p.modelo] ?? p.modelo
                            }}{{
                              personajes()[p.clave]?.rol ? ', ' + personajes()[p.clave]?.rol : ''
                            }}</small
                          >
                        </p>
                      }
                      @if (personajes()[p.clave]; as per) {
                        <div class="campos campos-puesto">
                          @if (vista() !== 'dialogos') {
                            <label
                              >Nombre del personaje
                              <input
                                [value]="per.nombre"
                                (input)="editar(p.clave, 'nombre', $event)"
                                maxlength="120"
                                [disabled]="bloqueado()"
                                [attr.data-prueba]="'nombre-' + p.npcId"
                            /></label>
                            <label
                              >Rol
                              <input
                                [value]="per.rol"
                                (input)="editar(p.clave, 'rol', $event)"
                                maxlength="120"
                                [disabled]="bloqueado()"
                                [attr.data-prueba]="'rol-' + p.npcId"
                            /></label>
                          }
                          @if (vista() !== 'personajes') {
                            <label class="campo-dialogo"
                              >Diálogo
                              <textarea
                                rows="4"
                                [value]="per.dialogo"
                                (input)="editar(p.clave, 'dialogo', $event)"
                                [disabled]="bloqueado()"
                                [attr.aria-describedby]="'ayuda-' + p.npcId"
                                [attr.data-prueba]="'dialogo-' + p.npcId"
                              ></textarea>
                            </label>
                            <small class="etiqueta-real" [id]="'ayuda-' + p.npcId"
                              >Una línea en blanco separa las intervenciones ·
                              {{ contarIntervenciones(per.dialogo) }}
                              {{
                                contarIntervenciones(per.dialogo) === 1
                                  ? 'intervención'
                                  : 'intervenciones'
                              }}</small
                            >
                          }
                        </div>
                      }
                    </div>
                  }
                }
              </fieldset>
            }
          }
        }

        @if (muestra('vista-previa')) {
          <section
            class="etapa-bloque revision"
            aria-labelledby="revision-titulo"
            data-prueba="revision"
          >
            <h4 id="revision-titulo">
              {{ vista() === 'completo' ? '6. Revisión' : 'Revisión del diseño' }}
            </h4>
            @if (resumen().length) {
              <ul class="resumen">
                @for (r of resumen(); track r.edificio) {
                  <li>
                    <strong>{{ r.edificio }}</strong>
                    @if (r.personajes.length) {
                      <ul>
                        @for (p of r.personajes; track p.texto) {
                          <li>{{ p.texto }}</li>
                        }
                      </ul>
                    } @else {
                      <span class="etiqueta-real"> · sin personajes</span>
                    }
                  </li>
                }
              </ul>
            } @else {
              <p class="etiqueta-real">Todavía no hay edificios en el caso.</p>
            }
            @if (erroresLocales().length) {
              <ul class="error-campo" data-prueba="errores-locales">
                @for (err of erroresLocales(); track $index) {
                  <li>{{ describir(err) }}</li>
                }
              </ul>
            }
          </section>
        } @else if (erroresLocales().length && hayCambios()) {
          <ul class="error-campo" data-prueba="errores-locales">
            @for (err of erroresLocales(); track $index) {
              <li>{{ describir(err) }}</li>
            }
          </ul>
        }

        <div class="acciones">
          <button
            type="button"
            (click)="guardar()"
            [disabled]="bloqueado() || erroresGuardado().length > 0 || !hayCambios()"
            data-prueba="guardar-narrativa"
          >
            Guardar en el caso
          </button>
          @if (muestra('vista-previa')) {
            <button
              type="button"
              (click)="vistaPrevia()"
              [disabled]="bloqueado() || !guardado() || hayCambios()"
              data-prueba="vista-previa"
              aria-describedby="ayuda-vista-previa"
            >
              {{ vista() === 'completo' ? '7. ' : '' }}Vista previa en la ciudad 3D
            </button>
          }
          @if (vista() === 'completo') {
            <button
              type="button"
              (click)="publicar()"
              [disabled]="!puedePublicar()"
              data-prueba="publicar-narrativa"
              aria-describedby="ayuda-publicar"
            >
              Publicar guion para los estudiantes
            </button>
          }
        </div>
        @if (vista() === 'completo') {
          <p class="etiqueta-real" id="ayuda-publicar" data-prueba="estado-publicacion">
            @if (publicado(); as p) {
              Guion publicado: versión {{ p.version }} · huella
              <span class="mono">{{ p.hashDefinicion.slice(0, 12) }}…</span>.
              @if (guardado()?.estado === 'Borrador') {
                Hay un borrador más reciente sin publicar.
              }
            } @else {
              Aún no hay guion publicado: los estudiantes solo lo reciben después de publicarlo.
            }
            Publica antes de programar la sesión; después el guion queda bloqueado.
            @if (faltanDialogos()) {
              Para publicar, cada personaje necesita su diálogo.
            }
          </p>
        }
        @if (muestra('vista-previa')) {
          <p class="etiqueta-real" id="ayuda-vista-previa">
            @if (noDisponible()) {
              Sin el diseño 3D habilitado en el servidor no se puede guardar ni abrir la vista
              previa.
            } @else if (!guardado()) {
              Guarda el caso para poder verlo en la ciudad 3D.
            } @else if (hayCambios()) {
              Guarda los cambios: la vista previa muestra la versión guardada en el servidor.
            } @else {
              La vista previa usa exactamente la versión guardada.
            }
          </p>
        }
        @if (guardado(); as g) {
          <p class="etiqueta-real" data-prueba="narrativa-guardada">
            Guardado en el servidor: versión {{ g.version }} ·
            {{ g.estado === 'Publicado' ? 'publicado' : 'sin publicar' }}
          </p>
        }
      } @else {
        <p class="mensaje">Cargando el catálogo visual…</p>
      }
    </section>
  `,
})
export class ConstructorCasoVisual {
  readonly idCaso = input.required<string>();
  /** DC-CIERRE-DOCENTE-03: parte visible; el estado no se pierde al cambiar de etapa. */
  readonly vista = input<VistaConstructorVisual>('completo');
  protected readonly tituloVista: Readonly<Record<VistaConstructorVisual, string>> = {
    completo: 'Constructor del caso en la ciudad 3D',
    escenarios: 'Escenarios',
    personajes: 'Personajes',
    dialogos: 'Diálogos',
    'vista-previa': 'Vista previa',
  };
  protected readonly ayudaVista: Readonly<Record<VistaConstructorVisual, string>> = {
    completo:
      'Elige los edificios y los personajes que participan y escribe lo que dice cada uno. Lo que no elijas queda cerrado o vacío en la simulación.',
    escenarios:
      'Elige los edificios de la ciudad 3D donde ocurre el caso. Los que no elijas quedan cerrados en la simulación.',
    personajes:
      'En cada edificio elegido, marca los personajes que participan y escribe su nombre y su rol.',
    dialogos: 'Escribe lo que dice cada personaje. Una línea en blanco separa sus intervenciones.',
    'vista-previa': 'Revisa el diseño guardado y ábrelo en la ciudad 3D antes de publicar.',
  };
  protected muestra(parte: Exclude<VistaConstructorVisual, 'completo'>): boolean {
    const v = this.vista();
    return v === 'completo' || v === parte;
  }
  private readonly api = inject(CasosM3Api);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly modelos: Record<string, string> = {
    medico: 'Médico',
    'paciente-acostado': 'Paciente (en camilla)',
    oficial: 'Oficial de Policía',
    fiscal: 'Fiscal',
  };
  protected readonly textoEstado = TEXTO_ESTADO;
  protected readonly contarIntervenciones = contarIntervenciones;
  protected readonly catalogo = signal<CatalogoCargado | null>(null);
  protected readonly edificios = signal<string[]>([]);
  protected readonly personajes = signal<Record<string, Personaje>>({});
  protected readonly guardado = signal<GuionGuardado | null>(null);
  /** Versión publicada vigente (la que M5 fija en los intentos nuevos). */
  protected readonly publicado = signal<GuionGuardado | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly aviso = signal<{
    tipo: 'exito' | 'error' | 'info';
    texto: string;
    detalle?: string;
  } | null>(null);
  /**
   * FE-UX-06 (DC-MVP-09-R12): el servidor respondió 404 al pedir la narrativa del caso (p. ej. narrativa M3 apagada en
   * este entorno). No se ofrece una edición que no se podrá guardar: los campos y acciones quedan desactivados.
   */
  protected readonly noDisponible = signal(false);
  protected readonly bloqueado = computed(() => this.ocupado() || this.noDisponible());

  protected readonly seleccion = computed<SeleccionCaso>(() => {
    const cat = this.catalogo()?.catalogo;
    const orden = cat ? cat.puestos.map((p) => p.clave) : [];
    const ordenEdificios = cat ? cat.edificios.map((e) => e.clave) : [];
    return {
      edificios: [...this.edificios()].sort(
        (a, b) => ordenEdificios.indexOf(a) - ordenEdificios.indexOf(b),
      ),
      personajes: Object.entries(this.personajes())
        .sort(([a], [b]) => orden.indexOf(a) - orden.indexOf(b))
        .map(([puesto, p]) => ({ puesto, ...p })),
    };
  });
  protected readonly erroresLocales = computed(() => {
    const cat = this.catalogo()?.catalogo;
    return cat ? validarSeleccion(cat, this.seleccion()) : [];
  });

  /**
   * DC-CIERRE-AJUSTE-01: lo que impide GUARDAR el borrador. Un diálogo pendiente no lo bloquea (M3 acepta personajes
   * sin intervención); sí bloquea publicar, porque `puedePublicar` exige `erroresLocales()` vacío.
   */
  protected readonly erroresGuardado = computed(() =>
    this.erroresLocales().filter((e) => e.codigo !== 'DIALOGO_REQUERIDO'),
  );
  protected readonly faltanDialogos = computed(() =>
    this.erroresLocales().some((e) => e.codigo === 'DIALOGO_REQUERIDO'),
  );

  /** Cambios sin guardar: el guion que saldría del formulario frente al que devolvió el servidor (misma normalización). */
  protected readonly hayCambios = computed(() => {
    const cat = this.catalogo()?.catalogo;
    if (!cat) return false;
    const actual = JSON.stringify(construirGuion(cat, this.seleccion()));
    const g = this.guardado();
    if (!g) return this.seleccion().edificios.length > 0 || this.seleccion().personajes.length > 0;
    const guardadoSel = seleccionDesdeGuion(g.definicion as unknown as GuionM3);
    const ordenEdificios = cat.edificios.map((e) => e.clave),
      orden = cat.puestos.map((p) => p.clave);
    const normal = {
      edificios: [...guardadoSel.edificios].sort(
        (a, b) => ordenEdificios.indexOf(a) - ordenEdificios.indexOf(b),
      ),
      personajes: [...guardadoSel.personajes].sort(
        (a, b) => orden.indexOf(a.puesto) - orden.indexOf(b.puesto),
      ),
    };
    return actual !== JSON.stringify(construirGuion(cat, normal));
  });

  /** DC-CIERRE-DOCENTE-03: el constructor por etapas avisa de cambios sin guardar al salir del diseño 3D. */
  readonly cambiosPendientes = computed(() => this.hayCambios());

  protected readonly estadoGuardado = computed(() =>
    !this.guardado()
      ? { clave: 'nuevo', texto: this.hayCambios() ? 'Sin guardar' : 'Caso sin diseño 3D' }
      : this.hayCambios()
        ? { clave: 'cambios', texto: 'Cambios sin guardar' }
        : this.guardado()!.estado === 'Publicado'
          ? { clave: 'guardado', texto: `Publicado · versión ${this.guardado()!.version}` }
          : {
              clave: 'guardado',
              texto: `Guardado · versión ${this.guardado()!.version} · sin publicar`,
            },
  );

  /** Solo se publica un borrador ya guardado y sin cambios pendientes: lo publicado es exactamente lo guardado. */
  protected readonly puedePublicar = computed(
    () =>
      !this.bloqueado() &&
      this.guardado()?.estado === 'Borrador' &&
      !this.hayCambios() &&
      this.erroresLocales().length === 0,
  );

  protected readonly etapas = computed<Etapa[]>(() => {
    const s = this.seleccion();
    const errores = this.erroresLocales();
    const conCodigo = (c: string) => errores.some((e) => e.codigo === c);
    const nE = s.edificios.length,
      nP = s.personajes.length;
    const narrativaOk = nP > 0 && !conCodigo('NOMBRE_REQUERIDO');
    const dialogosOk =
      nP > 0 &&
      !conCodigo('DIALOGO_REQUERIDO') &&
      !conCodigo('TEXTO_DEMASIADO_LARGO') &&
      !conCodigo('MARCADO_NO_PERMITIDO');
    const revisionOk = nE > 0 && errores.length === 0;
    const previaOk = !!this.guardado() && !this.hayCambios();
    return [
      { numero: 1, titulo: 'Información del caso', estado: 'completa', detalle: 'caso creado' },
      {
        numero: 2,
        titulo: 'Edificios',
        estado: nE ? 'completa' : 'pendiente',
        detalle: `${nE} de ${this.catalogo()?.catalogo.edificios.length ?? 0}`,
      },
      {
        numero: 3,
        titulo: 'Personajes',
        estado: nP ? 'completa' : nE ? 'pendiente' : 'bloqueada',
        detalle: `${nP} ${nP === 1 ? 'personaje' : 'personajes'}`,
      },
      {
        numero: 4,
        titulo: 'Narrativa',
        estado: narrativaOk ? 'completa' : nP ? 'pendiente' : 'bloqueada',
        detalle: 'nombre y rol',
      },
      {
        numero: 5,
        titulo: 'Diálogos',
        estado: dialogosOk ? 'completa' : nP ? 'pendiente' : 'bloqueada',
        detalle: 'intervenciones',
      },
      {
        numero: 6,
        titulo: 'Revisión',
        estado: revisionOk ? 'completa' : nE ? 'pendiente' : 'bloqueada',
        detalle: errores.length ? `${errores.length} por corregir` : 'sin errores',
      },
      {
        numero: 7,
        titulo: 'Vista previa',
        estado: previaOk ? 'completa' : this.guardado() ? 'pendiente' : 'bloqueada',
        detalle: previaOk ? 'disponible' : 'requiere guardar',
      },
    ];
  });

  protected readonly resumen = computed(() => {
    const cat = this.catalogo()?.catalogo;
    if (!cat) return [];
    const s = this.seleccion();
    return s.edificios.map((clave) => ({
      edificio: cat.edificios.find((e) => e.clave === clave)?.nombre ?? clave,
      personajes: s.personajes
        .filter((p) => cat.puestos.find((x) => x.clave === p.puesto)?.edificio === clave)
        .map((p) => {
          const modelo = cat.puestos.find((x) => x.clave === p.puesto)?.modelo ?? '';
          const n = contarIntervenciones(p.dialogo);
          return {
            texto: `${p.nombre.trim() || 'Sin nombre'} — ${this.modelos[modelo] ?? modelo}${p.rol.trim() ? ', ' + p.rol.trim() : ''} · ${n} ${n === 1 ? 'intervención' : 'intervenciones'}`,
          };
        }),
    }));
  });

  constructor() {
    cargarCatalogoVisual().then(
      (c) => this.catalogo.set(c),
      () => this.aviso.set({ tipo: 'error', texto: 'No se pudo cargar el catálogo visual.' }),
    );
    effect(() => this.recuperar(this.idCaso()));
  }

  protected capacidad(edificio: string): number {
    const cat = this.catalogo()?.catalogo;
    return cat ? capacidadEfectiva(cat, edificio) : 0;
  }
  protected ocupacion(edificio: string): number {
    return this.puestosDe(edificio).filter((p) => !!this.personajes()[p.clave]).length;
  }
  protected puestosDe(edificio: string) {
    return this.catalogo()?.catalogo.puestos.filter((p) => p.edificio === edificio) ?? [];
  }

  protected alternarEdificio(clave: string): void {
    const activo = this.edificios().includes(clave);
    this.edificios.update((l) => (activo ? l.filter((e) => e !== clave) : [...l, clave]));
    if (activo) {
      const puestos = new Set(this.puestosDe(clave).map((p) => p.clave));
      this.personajes.update((m) =>
        Object.fromEntries(Object.entries(m).filter(([k]) => !puestos.has(k))),
      );
    }
  }
  protected alternarPuesto(clave: string): void {
    this.personajes.update((m) => {
      if (m[clave]) {
        const { [clave]: _, ...resto } = m;
        return resto;
      }
      return { ...m, [clave]: { nombre: '', rol: '', dialogo: '' } };
    });
  }
  protected editar(clave: string, campo: keyof Personaje, evento: Event): void {
    const valor = (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.personajes.update((m) => ({ ...m, [clave]: { ...m[clave], [campo]: valor } }));
  }

  protected describir(e: { campo: string; codigo: string }): string {
    const textos: Record<string, string> = {
      EDIFICIO_REQUERIDO: 'Elige al menos un edificio.',
      CAPACIDAD_EXCEDIDA: 'Hay más personajes que puestos en ese edificio.',
      PUESTO_DUPLICADO: 'Ese puesto ya está ocupado.',
      EDIFICIO_NO_SELECCIONADO: 'El personaje pertenece a un edificio no elegido.',
      NOMBRE_REQUERIDO: 'Falta el nombre del personaje.',
      DIALOGO_REQUERIDO:
        'Falta el diálogo: puedes guardar el borrador, pero es obligatorio antes de publicar.',
      TEXTO_DEMASIADO_LARGO: 'Cada intervención admite hasta 1000 caracteres.',
      MARCADO_NO_PERMITIDO: 'El texto no puede contener etiquetas.',
    };
    const lugar = this.nombreLegible(e.campo);
    return `${lugar ? lugar + ': ' : ''}${textos[e.codigo] ?? e.codigo}`;
  }

  /** DC-CIERRE-AJUSTE-01: nombre comprensible del personaje o edificio en lugar de su identificador técnico. */
  private nombreLegible(campo: string): string {
    const cat = this.catalogo()?.catalogo;
    if (!cat || campo === 'edificios') return '';
    const edificio = cat.edificios.find((x) => x.clave === campo);
    if (edificio) return edificio.nombre;
    const indice = /^personajes\[(\d+)\]/.exec(campo);
    const clave = indice ? this.seleccion().personajes[Number(indice[1])]?.puesto : campo;
    const puesto = cat.puestos.find((x) => x.clave === clave);
    if (!puesto) return campo;
    const nombre = this.personajes()[puesto.clave]?.nombre.trim();
    const sitio = cat.edificios.find((x) => x.clave === puesto.edificio)?.nombre ?? '';
    const modelo = this.modelos[puesto.modelo] ?? puesto.modelo;
    return nombre ? `${nombre} (${sitio})` : `Personaje sin nombre · ${modelo}, ${sitio}`;
  }

  protected guardar(): void {
    const cat = this.catalogo()?.catalogo;
    if (!cat || this.bloqueado() || this.erroresGuardado().length) return;
    const idCaso = this.idCaso();
    this.ocupado.set(true);
    this.aviso.set(null);
    // Persistencia: tras el PUT se vuelve a consultar la narrativa y se muestra lo que devuelve el servidor.
    this.api
      .guardarNarrativa(idCaso, construirGuion(cat, this.seleccion()))
      .pipe(
        switchMap(() => this.api.narrativa(idCaso)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (n) => {
          this.aplicar(n);
          this.ocupado.set(false);
          this.aviso.set({
            tipo: 'exito',
            texto: this.faltanDialogos()
              ? 'Borrador guardado y verificado en el servidor. Completa los diálogos pendientes antes de publicar.'
              : 'Caso guardado y verificado en el servidor. Publícalo para que lo reciban los estudiantes.',
          });
        },
        error: (e: unknown) => this.fallar(e),
      });
  }

  protected publicar(): void {
    if (!this.puedePublicar()) return;
    const idCaso = this.idCaso();
    this.ocupado.set(true);
    this.aviso.set(null);
    this.api
      .publicarNarrativa(idCaso)
      .pipe(
        switchMap(() => this.api.narrativa(idCaso)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (n) => {
          this.aplicar(n);
          this.ocupado.set(false);
          this.aviso.set({
            tipo: 'exito',
            texto: `Guion publicado (versión ${n.publicado?.version ?? '—'}). Los intentos que se inicien desde ahora usarán esta versión.`,
          });
        },
        error: (e: unknown) => this.fallar(e),
      });
  }

  protected vistaPrevia(): void {
    if (!this.guardado() || this.hayCambios()) return;
    void this.router.navigate(['/simulador-unreal'], {
      state: { vistaPreviaDocente: { idCaso: this.idCaso() } },
    });
  }

  private recuperar(idCaso: string): void {
    this.ocupado.set(true);
    this.noDisponible.set(false);
    this.api
      .narrativa(idCaso)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (n) => {
          this.aplicar(n);
          this.ocupado.set(false);
        },
        error: (e: unknown) => {
          if (aFalloAcademico(e).estado === 404) {
            this.ocupado.set(false);
            this.noDisponible.set(true);
            return;
          }
          this.fallar(e);
        },
      });
  }

  /** El editor muestra el borrador; si no lo hay (p. ej. recién publicado), la versión publicada vigente. */
  private aplicar(n: NarrativaDocente): void {
    const guion = n.borrador ?? n.publicado;
    this.publicado.set(n.publicado);
    this.guardado.set(guion);
    if (!guion) {
      this.edificios.set([]);
      this.personajes.set({});
      return;
    }
    const s = seleccionDesdeGuion(guion.definicion as unknown as GuionM3);
    this.edificios.set([...s.edificios]);
    this.personajes.set(
      Object.fromEntries(
        s.personajes.map((p) => [p.puesto, { nombre: p.nombre, rol: p.rol, dialogo: p.dialogo }]),
      ),
    );
  }

  private fallar(e: unknown): void {
    this.ocupado.set(false);
    const errores: ErrorGuion[] = erroresGuion(e);
    if (errores.length) {
      // FE-UX-06 (DC-MVP-09-R07-IMP): el docente lee qué corregir, no el código interno de validación.
      this.aviso.set({
        tipo: 'error',
        texto: `El servidor no guardó el caso. Corrige: ${errores.map((x) => this.describir(x)).join(' ')}`,
      });
      return;
    }
    const fallo = aFalloAcademico(e);
    const porCodigo: Record<string, string> = {
      CONTENIDO_BLOQUEADO:
        'El caso ya tiene una sesión programada: el guion quedó bloqueado y no se puede modificar ni publicar.',
      CASO_NO_PUBLICABLE:
        'Publica primero el caso (preguntas y rúbrica) y después publica el guion.',
      SIN_BORRADOR: 'No hay un borrador guardado para publicar.',
      CASE_NOT_EDITABLE: 'El caso está archivado y no admite cambios.',
    };
    if (fallo.codigo && porCodigo[fallo.codigo]) {
      this.aviso.set({
        tipo: 'error',
        texto: porCodigo[fallo.codigo],
        detalle: detalleTecnico(fallo),
      });
      return;
    }
    this.aviso.set({ tipo: 'error', texto: mensajeFallo(fallo), detalle: detalleTecnico(fallo) });
  }
}
