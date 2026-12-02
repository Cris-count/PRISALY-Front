import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';
import { API_CONFIG, construirUrlApi } from '../../core/config/api.config';
import { aFalloAcademico, contextoAcademico, esUuid, respuestaInvalida } from './academico-http';

/**
 * DC-CIERRE-DOCENTE-01 · Lo que el personal (docente o administrador activo) ve de un estudiante en
 * `GET /v1/personal/estudiantes?q=`: lo justo para reconocerlo y convocarlo. Sin identificador de usuario.
 */
export interface EstudiantePersonal {
  readonly idEstudiante: string;
  readonly nombre: string;
  readonly correo: string;
  readonly estado: string;
}

export interface AltaEstudiantePersonal {
  readonly nombre: string;
  readonly correo: string;
}

const texto = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

export function leerEstudiantePersonal(v: unknown): EstudiantePersonal {
  const e = v as Partial<Record<keyof EstudiantePersonal, unknown>> | null;
  if (!e || !esUuid(e.idEstudiante) || !texto(e.nombre) || !texto(e.correo) || !texto(e.estado)) {
    throw respuestaInvalida();
  }
  return { idEstudiante: e.idEstudiante, nombre: e.nombre, correo: e.correo, estado: e.estado };
}

function leerItems(v: unknown): EstudiantePersonal[] {
  const items = (v as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) throw respuestaInvalida();
  return items.map(leerEstudiantePersonal);
}

/**
 * Estudiantes para el personal docente (M1). El Backend exige un docente o administrador activo y
 * `PRISALY_M1_ALTA_ESTUDIANTES_ENABLED`; sin él la ruta no existe (404). La búsqueda es por nombre o
 * correo (máximo 20); el alta usa `POST /v1/personal/estudiantes` y rechaza correos repetidos (409).
 */
@Injectable({ providedIn: 'root' })
export class EstudiantesPersonalApi {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_CONFIG);

  buscar(q: string): Observable<EstudiantePersonal[]> {
    const t = q.trim();
    const url = construirUrlApi(this.api, 'v1/personal/estudiantes') + (t ? `?q=${encodeURIComponent(t)}` : '');
    return this.http.get<unknown>(url, { context: contextoAcademico() }).pipe(
      catchError((e: unknown) => throwError(() => aFalloAcademico(e))),
      map(leerItems),
    );
  }

  registrar(alta: AltaEstudiantePersonal): Observable<EstudiantePersonal> {
    const cuerpo = { nombre: alta.nombre.trim(), correo: alta.correo.trim() };
    return this.http
      .post<unknown>(construirUrlApi(this.api, 'v1/personal/estudiantes'), cuerpo, {
        context: contextoAcademico(),
      })
      .pipe(
        catchError((e: unknown) => throwError(() => aFalloAcademico(e))),
        map(leerEstudiantePersonal),
      );
  }
}
