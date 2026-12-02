import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { VISOR_QA_HABILITADO } from '../simulador/unreal/acceso-simulador';
import { SESION_VISUAL_UNREAL } from '../simulador/unreal/configuracion-unreal';
import { API_F1_POR_DEFECTO } from './portal-api-f1.testing';
import { PortalEstudiante, intentosPorConvocatoria } from './portal-estudiante';
import {
  ConvocatoriaEstudiante,
  FalloPortal,
  IntentoPropio,
  NarrativaIntentoM5,
  PortalEstudianteApi,
  leerExpedienteInicial,
  leerIntentosPropios,
  leerPerfilEstudiante,
} from './portal-estudiante.api';
import { RelojIntento } from './reloj-intento';

const S = '33333333-3333-4333-8333-333333333333';
const CV = '55555555-5555-4555-8555-555555555555';
const C = '44444444-4444-4444-8444-444444444444';
const I1 = '11111111-1111-4111-8111-111111111111';
const I2 = '22222222-2222-4222-8222-222222222222';
const T = Date.parse('2026-12-02T15:10:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

const conv = (estadoSesion = 'EnCurso'): ConvocatoriaEstudiante => ({
  idConvocatoria: CV, idSesion: S, idCaso: C, estadoSesion, inicioPrevisto: null, finPrevisto: null,
  tiempoMaximoParticipacionSegundos: 3600,
});
const intento = (idIntento: string, numeroIntento: number, estado: 'EnCurso' | 'Finalizado', limite: number): IntentoPropio => ({
  idConvocatoria: CV, idSesion: S, idIntento, numeroIntento, estado, motivoFinalizacion: estado === 'Finalizado' ? 'ENTREGA_ESTUDIANTE' : null,
  fase: estado === 'Finalizado' ? 'CUESTIONARIO' : 'EXPLORACION', inicio: iso(T - 600_000), limiteTemporal: iso(limite),
  fin: estado === 'Finalizado' ? iso(T - 60_000) : null,
});
const NARRATIVA = {
  idIntento: I2, idGuion: '66666666-6666-4666-8666-666666666666', version: 1, hashDefinicion: 'a'.repeat(64),
  definicion: { formato: 'prisaly-guion-1', inicio: 'h', espacios: [{ idEspacio: 'h', titulo: 'Hospital' }], personajes: [], intervenciones: [] },
} as unknown as NarrativaIntentoM5;

/** DC-CIERRE-F1-01 · integración del portal con C3 (perfil), C2a (intentos propios) y C1 (expediente). */
describe('Portal estudiantil · DC-CIERRE-F1-01 (C3, C2a, C1)', () => {
  beforeEach(() => sessionStorage.removeItem('prisaly.portal.intentos'));
  afterEach(() => TestBed.inject(RelojIntento).limpiar());

  function crear(api: Record<string, unknown>, visor = false) {
    TestBed.configureTestingModule({
      imports: [PortalEstudiante],
      providers: [
        provideRouter([]),
        { provide: VISOR_QA_HABILITADO, useValue: visor },
        { provide: PortalEstudianteApi, useValue: { ...API_F1_POR_DEFECTO, convocatorias: () => of([conv()]), ...api } },
        { provide: SESION_VISUAL_UNREAL, useValue: null },
      ],
    });
    const f = TestBed.createComponent(PortalEstudiante);
    f.detectChanges();
    const raiz = f.nativeElement as HTMLElement;
    return { f, raiz, $: (sel: string) => raiz.querySelector(`[data-prueba="${sel}"]`) as HTMLElement | null };
  }

  // --- C3 ---------------------------------------------------------------------------------------------------------

  it('C3: la cabecera muestra el nombre y el correo de la cuenta autenticada', () => {
    const t = crear({ perfil: () => of({ nombre: 'Estudiante UX-03', correo: 'estudiante.ux03@prisaly.test' }) });
    expect(t.$('portal-nombre')!.textContent).toBe('Estudiante UX-03');
    expect(t.$('portal-correo')!.textContent).toBe('estudiante.ux03@prisaly.test');
  });

  it('C3: sin perfil disponible solo se afirma la sesión activa', () => {
    const t = crear({});
    expect(t.$('portal-sesion')!.textContent).toContain('Sesión de estudiante activa');
    expect(t.$('portal-nombre')).toBeNull();
  });

  it('C3: al cerrar sesión se vacían el nombre, el correo y los intentos', () => {
    const t = crear({
      perfil: () => of({ nombre: 'Estudiante UX-03', correo: 'e@prisaly.test' }),
      intentosPropios: () => of({ ahoraServidor: iso(T), intentos: [intento(I1, 1, 'EnCurso', T + 600_000)] }),
      cerrarSesion: () => of(undefined),
    });
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    t.$('portal-salir')!.click();
    t.f.detectChanges();
    expect(t.$('portal-nombre')).toBeNull();
    expect(t.$('portal-estado-intento')).toBeNull();
  });

  // --- C2a --------------------------------------------------------------------------------------------------------

  it('C2a: el intento vigente es el de mayor número; se marca la repetición sin juzgar su validez académica', () => {
    const r = intentosPorConvocatoria(
      { ahoraServidor: iso(T), intentos: [intento(I1, 1, 'Finalizado', T + 1), intento(I2, 2, 'EnCurso', T + 600_000)] }, T);
    expect(r[CV].vigente.idIntento).toBe(I2);
    expect(r[CV].estado).toBe('EnCurso');
    expect(r[CV].repeticion).toBeTrue();
    expect(r[CV].total).toBe(2);
  });

  it('C2a: «Tiempo agotado» se decide con el reloj del servidor, no con el del navegador', () => {
    const propios = { ahoraServidor: iso(T), intentos: [intento(I1, 1, 'EnCurso', T + 1_000)] };
    expect(intentosPorConvocatoria(propios, T)[CV].estado).toBe('EnCurso');
    expect(intentosPorConvocatoria(propios, T + 1_000)[CV].estado).toBe('TiempoAgotado');
    expect(intentosPorConvocatoria(null, T)).toEqual({});
  });

  it('C2a: la tarjeta usa el servidor (otro navegador ve el mismo intento) y no escribe en sessionStorage', () => {
    const ahora = Date.now();
    const t = crear({
      intentosPropios: () => of({ ahoraServidor: iso(ahora), intentos: [intento(I1, 1, 'EnCurso', ahora + 3_600_000)] }),
    });
    const estado = t.$('portal-estado-intento')!;
    expect(estado.getAttribute('data-estado')).toBe('EnCurso');
    expect(estado.textContent).toContain('Intento 1: en curso');
    expect(t.$('portal-entrar')!.textContent!.trim()).toBe('Iniciar o continuar');
    expect(t.$('portal-ver-resultado')).toBeNull();
    expect(sessionStorage.getItem('prisaly.portal.intentos')).toBeNull();
  });

  it('C2a: un servidor adelantado marca «tiempo agotado» aunque el navegador vaya atrasado', () => {
    const ahora = Date.now();
    const t = crear({
      // El servidor va 10 min por delante; el límite ya pasó para él, no para el navegador.
      intentosPropios: () => of({ ahoraServidor: iso(ahora + 600_000), intentos: [intento(I1, 1, 'EnCurso', ahora + 300_000)] }),
    });
    expect(t.$('portal-estado-intento')!.getAttribute('data-estado')).toBe('TiempoAgotado');
    expect(t.$('portal-estado-intento')!.textContent).toContain('tiempo agotado');
  });

  it('C2a + resultado: intento finalizado con 404 de calificación se muestra como «Resultado pendiente»', () => {
    const resultado = jasmine.createSpy('resultado').and.returnValue(of(null));
    const t = crear({
      intentosPropios: () => of({ ahoraServidor: iso(T), intentos: [intento(I1, 1, 'Finalizado', T)] }),
      resultado,
    });
    expect(resultado).toHaveBeenCalledOnceWith(I1);
    expect(t.$('portal-estado-resultado')!.textContent).toContain('Resultado pendiente');
    expect(t.$('portal-entrar')!.textContent!.trim()).toBe('Iniciar otro intento');
    (t.$('portal-ver-resultado') as HTMLButtonElement).click();
    expect(resultado).toHaveBeenCalledWith(I1);
  });

  it('C2a + resultado: con calificación publicada se indica «Resultado publicado»', () => {
    const t = crear({
      intentosPropios: () => of({ ahoraServidor: iso(T), intentos: [intento(I1, 1, 'Finalizado', T)] }),
      resultado: () => of({ valor: 4.5, escala: '0-5', caracter: null, fechaLiberacion: iso(T), retroalimentacionGeneral: null }),
    });
    expect(t.$('portal-estado-resultado')!.textContent).toContain('Resultado publicado');
  });

  it('C2a: con repetición se muestra el intento 2 y la bandera, sin ocultar que existe el 1', () => {
    const ahora = Date.now();
    const t = crear({
      intentosPropios: () => of({ ahoraServidor: iso(ahora),
        intentos: [intento(I1, 1, 'Finalizado', ahora - 1), intento(I2, 2, 'EnCurso', ahora + 3_600_000)] }),
    });
    expect(t.$('portal-estado-intento')!.textContent).toContain('Intento 2: en curso');
    expect(t.$('portal-repeticion')).not.toBeNull();
  });

  it('C2a: si la consulta falla no se inventa ningún estado y la lista sigue visible', () => {
    const t = crear({ intentosPropios: () => throwError(() => new FalloPortal(503, 'M4_CONSULTA_NO_DISPONIBLE')) });
    expect(t.$('portal-estado-intento')).toBeNull();
    expect(t.raiz.querySelectorAll('[data-prueba="portal-convocatoria"]').length).toBe(1);
  });

  // --- C1 ---------------------------------------------------------------------------------------------------------

  it('C1: la tarjeta muestra el título real del caso del intento vigente', () => {
    const expediente = jasmine.createSpy('expediente').and.returnValue(of({ idIntento: I1, titulo: 'Herida en urgencias' }));
    const t = crear({
      intentosPropios: () => of({ ahoraServidor: iso(T), intentos: [intento(I1, 1, 'EnCurso', T + 600_000)] }),
      expediente,
    });
    expect(expediente).toHaveBeenCalledOnceWith(I1);
    expect(t.$('portal-titulo-convocatoria')!.textContent!.trim()).toBe('Herida en urgencias');
  });

  it('C1: sin intento o sin expediente se mantiene el texto genérico', () => {
    const t = crear({});
    expect(t.$('portal-titulo-convocatoria')!.textContent!.trim()).toBe('Sesión académica');
  });

  it('C1: en exploración el encabezado y el visor reciben el título real', () => {
    const navegar = jasmine.createSpy('navigate');
    const t = crear({
      iniciarOReanudar: () => of({ idIntento: I2, estado: 'EnCurso', inicio: null, limiteTemporal: null, respuestas: [], ahoraServidor: null }),
      fase: () => of({ idIntento: I2, estadoIntento: 'EnCurso', fase: 'EXPLORACION', limiteTemporal: null, ahoraServidor: null }),
      narrativa: () => of(NARRATIVA),
      expediente: () => of({ idIntento: I2, titulo: 'Herida en urgencias' }),
    }, true);
    spyOn(TestBed.inject(Router), 'navigate').and.callFake((...a: unknown[]) => { navegar(...a); return Promise.resolve(true); });
    (t.$('portal-entrar') as HTMLButtonElement).click();
    t.f.detectChanges();
    expect(t.$('portal-titulo-exploracion')!.textContent).toContain('Herida en urgencias');
    (t.f.componentInstance as unknown as { abrirSimulador(): void }).abrirSimulador();
    const estado = (navegar.calls.mostRecent().args[1] as { state: { tituloCaso: string | null } }).state;
    expect(estado.tituloCaso).toBe('Herida en urgencias');
  });

  // --- Lectura estricta de los contratos -------------------------------------------------------------------------

  it('lectura de C3, C2a y C1: rechaza respuestas que no cumplen el contrato', () => {
    expect(leerPerfilEstudiante({ nombre: 'N', correo: 'c@x' })).toEqual({ nombre: 'N', correo: 'c@x' });
    expect(() => leerPerfilEstudiante({ nombre: 'N' })).toThrowError(FalloPortal);
    const valido = { ahoraServidor: iso(T), intentos: [intento(I1, 1, 'EnCurso', T)] };
    expect(leerIntentosPropios(valido).intentos[0].idIntento).toBe(I1);
    expect(leerIntentosPropios({ ahoraServidor: iso(T), intentos: [] }).intentos).toEqual([]);
    expect(() => leerIntentosPropios({ intentos: [] })).toThrowError(FalloPortal);
    expect(() => leerIntentosPropios({ ahoraServidor: iso(T), intentos: [{ ...intento(I1, 1, 'EnCurso', T), estado: 'Otro' }] }))
      .toThrowError(FalloPortal);
    expect(leerIntentosPropios({ ahoraServidor: iso(T), intentos: [{ ...intento(I1, 1, 'EnCurso', T), fase: null }] }).intentos[0].fase)
      .toBeNull();
    expect(leerExpedienteInicial({ idIntento: I1, titulo: ' Caso ' }, I1)).toEqual({ idIntento: I1, titulo: 'Caso' });
    expect(() => leerExpedienteInicial({ idIntento: I2, titulo: 'Caso' }, I1)).toThrowError(FalloPortal);
    expect(() => leerExpedienteInicial({ idIntento: I1, titulo: '  ' }, I1)).toThrowError(FalloPortal);
  });
});
