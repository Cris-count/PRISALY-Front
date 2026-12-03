import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { aFalloAcademico, mensajeFallo } from './academico-http';
import { CAPACIDADES_DC99 } from './capacidades-dc99';
import { CasoDocente, CasosM3Api } from './casos-m3.api';

interface CasoRecordado extends CasoDocente {
  readonly propietario: string;
}

/**
 * Casos propios del docente, solo en memoria y por identidad, para reutilizarlos en casos, contenido, rúbricas y
 * sesiones. Con el listado M3 habilitado se cargan de `GET /v1/casos`; sin él, son los creados o consultados en la
 * sesión. No es una fuente académica: cada dato se leyó del Backend.
 */
@Injectable({ providedIn: 'root' })
export class CasosSesionStore {
  private readonly sesion = inject(SesionPersonalM1);
  private readonly api = inject(CasosM3Api);
  private readonly interno = signal<readonly CasoRecordado[]>([]);

  /**
   * DC-CIERRE-DOCENTE-02: con `listadoCasos` (GET /v1/casos), los casos propios se cargan una vez por usuario
   * verificado, cuando la sesión pasa a válida, también tras recargar la página. Lo piden los paneles docentes.
   */
  readonly listadoHabilitado = inject(CAPACIDADES_DC99).listadoCasos;
  readonly cargandoListado = signal(false);
  readonly falloListado = signal<string | null>(null);
  private listadoDe: string | null = null;

  private readonly usuario = computed(() => {
    const estado = this.sesion.estado();
    return estado.tipo === 'valida' ? estado.identidad.userId : null;
  });

  readonly casos = computed<readonly CasoDocente[]>(() => {
    const usuario = this.usuario();
    return usuario ? this.interno().filter((c) => c.propietario === usuario) : [];
  });

  constructor() {
    effect(() => {
      const estado = this.sesion.estado().tipo;
      if (
        estado === 'cerrando' ||
        estado === 'cierre-confirmado' ||
        estado === 'no-autenticada' ||
        estado === 'expirada'
      ) {
        this.interno.set([]);
        this.listadoDe = null;
        this.falloListado.set(null);
      }
    });
  }

  /** Carga el listado si aún no se cargó para el usuario verificado actual (sin reintentos en bucle). */
  asegurarListado(): void {
    const usuario = untracked(this.usuario);
    if (usuario && this.listadoDe !== usuario) this.cargarListado();
  }

  /** Vuelve a leer el listado del servidor (botón «Actualizar casos»). */
  cargarListado(): void {
    const usuario = untracked(this.usuario);
    if (!this.listadoHabilitado || !usuario || untracked(this.cargandoListado)) return;
    this.listadoDe = usuario;
    this.cargandoListado.set(true);
    this.falloListado.set(null);
    this.api.listado().subscribe({
      next: (lista) => {
        this.cargandoListado.set(false);
        if (untracked(this.usuario) === usuario) lista.forEach((c) => this.recordar(c));
      },
      error: (e: unknown) => {
        this.cargandoListado.set(false);
        this.falloListado.set(mensajeFallo(aFalloAcademico(e)));
      },
    });
  }

  recordar(caso: CasoDocente): void {
    const propietario = this.usuario();
    if (!propietario) return;
    this.interno.update((lista) => [
      { ...caso, propietario },
      ...lista.filter((c) => !(c.idCaso === caso.idCaso && c.propietario === propietario)),
    ]);
  }
}
