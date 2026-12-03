import { API_F1_POR_DEFECTO } from '../../estudiante/portal-api-f1.testing';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { firstValueFrom, isObservable, of, throwError } from 'rxjs';
import { DEMOSTRACIONES_HABILITADAS } from '../../autenticacion/entorno-demostracion';
import { FalloPortal, PortalEstudianteApi } from '../../estudiante/portal-estudiante.api';
import {
  ContextoAcademicoUnreal,
  requiereAccesoSimulador,
  VISOR_QA_HABILITADO,
} from './acceso-simulador';
const id = '11111111-1111-4111-8111-111111111111';
describe('Visor académico protegido', () => {
  function montar(
    habilitado = true,
    state: unknown = { idIntento: id, idSesion: id, idCaso: id },
    error = false,
    ajeno = false,
  ) {
    const api = {
      contenido: jasmine
        .createSpy()
        .and.returnValue(
          error
            ? throwError(() => new Error('denegado'))
            : of({
                idIntento: id,
                idSesion: id,
                caso: { idCaso: ajeno ? 'ajeno' : id, titulo: 'Título autorizado' },
              }),
        ),
    };
    const salida = {} as UrlTree;
    const router = {
      getCurrentNavigation: () => ({ extras: { state } }),
      createUrlTree: () => salida,
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: PortalEstudianteApi, useValue: { ...API_F1_POR_DEFECTO, ...api } },
        { provide: VISOR_QA_HABILITADO, useValue: habilitado },
        { provide: DEMOSTRACIONES_HABILITADAS, useValue: false },
      ],
    });
    const result = TestBed.runInInjectionContext(() =>
      requiereAccesoSimulador({} as never, {} as never),
    );
    return { result, api, salida };
  }
  it('apagado rechaza antes de consultar M5', () => {
    const x = montar(false);
    expect(x.result).toBe(x.salida);
    expect(x.api.contenido).not.toHaveBeenCalled();
  });
  it('entrada directa sin contexto no consulta M5', () => {
    const x = montar(true, null);
    expect(x.result).toBe(x.salida);
    expect(x.api.contenido).not.toHaveBeenCalled();
  });
  it('401 o titularidad denegada no abre el visor', async () => {
    const x = montar(true, { idIntento: id, idSesion: id, idCaso: id }, true);
    expect(await firstValueFrom(x.result as any)).toBe(x.salida);
    expect(TestBed.inject(ContextoAcademicoUnreal).actual()).toBeNull();
  });
  it('rechaza correspondencia de caso distinta sin conservar contexto', async () => {
    const x = montar(true, { idIntento: id, idSesion: id, idCaso: id }, false, true);
    expect(await firstValueFrom(x.result as any)).toBe(x.salida);
    expect(TestBed.inject(ContextoAcademicoUnreal).actual()).toBeNull();
  });
  it('M5 confirma identidad, titularidad y vinculación antes del acceso', async () => {
    const x = montar();
    expect(await firstValueFrom(x.result as any)).toBeTrue();
    expect(x.api.contenido).toHaveBeenCalledOnceWith(id);
    expect(TestBed.inject(ContextoAcademicoUnreal).actual()?.tituloCaso).toBe('Título autorizado');
  });
});

describe('Visor académico en EXPLORACION (DC-DIA-INTEGRACION-03, R2)', () => {
  const otro = '22222222-2222-4222-8222-222222222222';
  function montar(narrativa: () => unknown, convocatorias: unknown[], extra: Record<string, unknown> = {}) {
    const api = {
      contenido: () => throwError(() => new FalloPortal(409, 'CUESTIONARIO_NO_INICIADO')),
      narrativa: jasmine.createSpy().and.callFake(narrativa),
      convocatorias: () => of(convocatorias),
      ...extra,
    };
    const salida = {} as UrlTree;
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { getCurrentNavigation: () => ({ extras: { state: { idIntento: id, idSesion: id, idCaso: id } } }), createUrlTree: () => salida } },
        { provide: PortalEstudianteApi, useValue: { ...API_F1_POR_DEFECTO, ...api } },
        { provide: VISOR_QA_HABILITADO, useValue: true },
        { provide: DEMOSTRACIONES_HABILITADAS, useValue: false },
      ],
    });
    const result = TestBed.runInInjectionContext(() => requiereAccesoSimulador({} as never, {} as never));
    return { result, api, salida };
  }
  it('sin cuestionario iniciado, P1 y la convocatoria propia autorizan el visor', async () => {
    const x = montar(() => of({ idIntento: id }), [{ idSesion: id, idCaso: id }]);
    expect(await firstValueFrom(x.result as any)).toBeTrue();
    expect(x.api.narrativa).toHaveBeenCalledOnceWith(id);
    expect(TestBed.inject(ContextoAcademicoUnreal).actual()?.idIntento).toBe(id);
    // C1 no disponible (404 EXPEDIENTE_NO_DISPONIBLE): se conserva el texto genérico.
    expect(TestBed.inject(ContextoAcademicoUnreal).actual()?.tituloCaso).toBe('Caso situacional');
  });
  it('C1: sin título del portal, el visor usa el título real del expediente', async () => {
    const expediente = jasmine.createSpy('expediente').and.returnValue(of({ idIntento: id, titulo: 'Herida en urgencias' }));
    const x = montar(() => of({ idIntento: id }), [{ idSesion: id, idCaso: id }], { expediente });
    expect(await firstValueFrom(x.result as any)).toBeTrue();
    expect(expediente).toHaveBeenCalledOnceWith(id);
    expect(TestBed.inject(ContextoAcademicoUnreal).actual()?.tituloCaso).toBe('Herida en urgencias');
  });
  it('C1: el expediente no sustituye la autorización (P1 403 sigue cerrando el visor)', async () => {
    const expediente = () => of({ idIntento: id, titulo: 'Herida en urgencias' });
    const x = montar(() => throwError(() => new FalloPortal(403, 'FORBIDDEN')), [{ idSesion: id, idCaso: id }], { expediente });
    expect(await firstValueFrom(x.result as any)).toBe(x.salida);
    expect(TestBed.inject(ContextoAcademicoUnreal).actual()).toBeNull();
  });
  it('intento ajeno (P1 403) no abre el visor', async () => {
    const x = montar(() => throwError(() => new FalloPortal(403, 'FORBIDDEN')), [{ idSesion: id, idCaso: id }]);
    expect(await firstValueFrom(x.result as any)).toBe(x.salida);
    expect(TestBed.inject(ContextoAcademicoUnreal).actual()).toBeNull();
  });
  it('sesión o caso que no corresponden a una convocatoria propia no abren el visor', async () => {
    const x = montar(() => of({ idIntento: id }), [{ idSesion: id, idCaso: otro }]);
    expect(await firstValueFrom(x.result as any)).toBe(x.salida);
  });
});
