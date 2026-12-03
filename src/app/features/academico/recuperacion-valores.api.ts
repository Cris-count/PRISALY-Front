import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';

import { API_CONFIG, construirUrlApi } from '../../core/config/api.config';
import { contextoAcademico, esUuid } from './academico-http';

/**
 * DC-CIERRE-EVALUACION-FINAL-02 · «Completar valores de evaluación» (M3 `CasoRecuperacionValoresController`, V027):
 * - `GET  /v1/casos/{idCaso}/recuperacion-valores` → estado y elegibilidad (sin respuestas de estudiantes).
 * - `POST /v1/casos/{idCaso}/recuperacion-valores` `{motivo, confirmacion, valores:[{idPregunta, valorPregunta}]}`
 *   → 200 una sola vez; 409 `RECOVERY_*` si no procede; 403 si no es el docente propietario.
 * Excepción auditada a F303: solo inserta los valores que faltan; nunca modifica valores existentes.
 */
export interface PreguntaSinValor {
  readonly idPregunta: string;
  readonly enunciado: string;
  readonly escenario: string;
  readonly ordenEscenario: number;
  readonly orden: number;
}

export interface EstadoRecuperacion {
  readonly idCaso: string;
  readonly titulo: string;
  readonly elegible: boolean;
  readonly motivoNoElegible: string | null;
  readonly preguntasSinValor: readonly PreguntaSinValor[];
  readonly valoresRegistrados: number;
  readonly totalRegistrado: number;
  readonly sesiones: number;
  readonly participaciones: number;
  readonly intentosFinalizados: number;
  readonly calificaciones: number;
}

export interface ResultadoRecuperacion {
  readonly fecha: string;
  readonly totalPuntos: number;
}

export class FalloRecuperacion extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string | null,
  ) {
    super(codigo ?? `HTTP ${estado}`);
  }
}

function aFallo(e: unknown): FalloRecuperacion {
  if (e instanceof FalloRecuperacion) return e;
  if (e instanceof HttpErrorResponse) {
    const c = (e.error ?? {}) as { code?: unknown };
    return new FalloRecuperacion(e.status, typeof c.code === 'string' ? c.code : null);
  }
  return new FalloRecuperacion(-1, null);
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function numero(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new FalloRecuperacion(-1, null);
  return n;
}

export function leerEstadoRecuperacion(v: unknown): EstadoRecuperacion {
  const r = v as Record<string, unknown> | null;
  if (!r || typeof r['elegible'] !== 'boolean' || !Array.isArray(r['preguntasSinValor'])) {
    throw new FalloRecuperacion(-1, null);
  }
  return {
    idCaso: texto(r['idCaso']),
    titulo: texto(r['titulo']),
    elegible: r['elegible'],
    motivoNoElegible: typeof r['motivoNoElegible'] === 'string' ? r['motivoNoElegible'] : null,
    preguntasSinValor: (r['preguntasSinValor'] as unknown[]).map((x) => {
      const p = x as Record<string, unknown> | null;
      if (!p || !esUuid(p['idPregunta'])) throw new FalloRecuperacion(-1, null);
      return {
        idPregunta: p['idPregunta'],
        enunciado: texto(p['enunciado']),
        escenario: texto(p['escenario']),
        ordenEscenario: numero(p['ordenEscenario']),
        orden: numero(p['orden']),
      };
    }),
    valoresRegistrados: numero(r['valoresRegistrados']),
    totalRegistrado: numero(r['totalRegistrado']),
    sesiones: numero(r['sesiones']),
    participaciones: numero(r['participaciones']),
    intentosFinalizados: numero(r['intentosFinalizados']),
    calificaciones: numero(r['calificaciones']),
  };
}

/** Mensaje de interfaz; nunca reproduce el mensaje técnico del servidor. */
export function mensajeRecuperacion(e: unknown): string {
  const f = e instanceof FalloRecuperacion ? e : null;
  switch (f?.codigo) {
    case 'RECOVERY_ALREADY_DONE':
      return 'Los valores de este caso ya se completaron. La reparación solo puede hacerse una vez y no permite modificarlos.';
    case 'RECOVERY_NO_MISSING_VALUES':
      return 'Todas las preguntas de este caso ya tienen valor. No hay nada que completar.';
    case 'RECOVERY_GRADES_EXIST':
      return 'El caso ya tiene calificaciones registradas; no se pueden completar valores.';
    case 'RECOVERY_VALUES_MISMATCH':
      return 'Debes indicar un valor para cada pregunta sin valor, y solo para ellas.';
    case 'RECOVERY_NOT_PUBLISHED':
    case 'RECOVERY_NO_RUBRIC':
    case 'RECOVERY_REJECTED':
      return 'El servidor no admite completar los valores de este caso.';
    case 'INVALID_CASE_REQUEST':
      return 'Revisa los datos: cada valor debe ser mayor que 0 con 2 decimales como máximo, la justificación debe tener entre 10 y 2000 caracteres y la confirmación es obligatoria.';
    case 'FORBIDDEN':
      return 'Solo el docente propietario del caso puede completar sus valores.';
  }
  if (f?.estado === 401) return 'Tu sesión de personal terminó. Vuelve a iniciar sesión.';
  return 'No fue posible completar la operación. Inténtalo de nuevo.';
}

@Injectable({ providedIn: 'root' })
export class RecuperacionValoresApi {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_CONFIG);

  estado(idCaso: string): Observable<EstadoRecuperacion> {
    if (!esUuid(idCaso)) return throwError(() => new FalloRecuperacion(-1, null));
    return this.http
      .get<unknown>(construirUrlApi(this.api, `v1/casos/${idCaso}/recuperacion-valores`), {
        context: contextoAcademico(),
      })
      .pipe(
        map(leerEstadoRecuperacion),
        catchError((e: unknown) => throwError(() => aFallo(e))),
      );
  }

  completar(
    idCaso: string,
    motivo: string,
    valores: readonly { idPregunta: string; valorPregunta: number }[],
  ): Observable<ResultadoRecuperacion> {
    if (!esUuid(idCaso)) return throwError(() => new FalloRecuperacion(-1, null));
    return this.http
      .post<unknown>(
        construirUrlApi(this.api, `v1/casos/${idCaso}/recuperacion-valores`),
        { motivo, confirmacion: true, valores },
        { context: contextoAcademico() },
      )
      .pipe(
        map((v) => {
          const r = v as Record<string, unknown> | null;
          return { fecha: texto(r?.['fecha']), totalPuntos: numero(r?.['totalPuntos']) };
        }),
        catchError((e: unknown) => throwError(() => aFallo(e))),
      );
  }
}
