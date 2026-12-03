import { API_F1_POR_DEFECTO } from './portal-api-f1.testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ContextoAcademicoUnreal, VISOR_QA_HABILITADO } from '../simulador/unreal/acceso-simulador';
import { SESION_VISUAL_UNREAL } from '../simulador/unreal/configuracion-unreal';
import { PortalEstudiante, grupoConvocatoria } from './portal-estudiante';
import { ConvocatoriaEstudiante, FalloPortal, NarrativaIntentoM5, PortalEstudianteApi } from './portal-estudiante.api';
import { RelojIntento } from './reloj-intento';

const I = '11111111-1111-4111-8111-111111111111';
const S = '33333333-3333-4333-8333-333333333333';
const C = '44444444-4444-4444-8444-444444444444';
const NARRATIVA = {
  idIntento: I, idGuion: '22222222-2222-4222-8222-222222222222', version: 1, hashDefinicion: 'a'.repeat(64),
  definicion: { formato: 'prisaly-guion-1', inicio: 'h', espacios: [{ idEspacio: 'h', titulo: 'Hospital' }], personajes: [], intervenciones: [] },
} as unknown as NarrativaIntentoM5;
const conv = (idSesion: string, estadoSesion: string, finPrevisto: string | null = null): ConvocatoriaEstudiante => ({
  idConvocatoria: idSesion, idSesion, idCaso: C, estadoSesion, inicioPrevisto: null, finPrevisto, tiempoMaximoParticipacionSegundos: 3600,
});

/** DC-SIM-UX-03-R1 · panel del estudiante, cierre de sesión y vencimiento del intento en el portal. */
describe('Portal estudiantil · DC-SIM-UX-03-R1', () => {
  // DC-SIM-UX-03-R1: sin intentos recordados por pruebas anteriores (el portal consulta su estado).
  beforeEach(() => sessionStorage.removeItem('prisaly.portal.intentos'));
  function crear(api: Partial<Record<keyof PortalEstudianteApi, unknown>>) {
    TestBed.configureTestingModule({
      imports: [PortalEstudiante],
      providers: [
        provideRouter([]),
        { provide: VISOR_QA_HABILITADO, useValue: false },
        { provide: PortalEstudianteApi, useValue: { ...API_F1_POR_DEFECTO, ...api } },
        { provide: SESION_VISUAL_UNREAL, useValue: null },
      ],
    });
    const f = TestBed.createComponent(PortalEstudiante);
    f.detectChanges();
    const raiz = f.nativeElement as HTMLElement;
    return { f, raiz, $: (sel: string) => raiz.querySelector(`[data-prueba="${sel}"]`) as HTMLElement | null };
  }
  afterEach(() => TestBed.inject(RelojIntento).limpiar());

  it('agrupa las convocatorias solo con el estado administrativo y el plazo que entrega M4', () => {
    const ahora = Date.parse('2026-12-01T20:00:00Z');
    expect(grupoConvocatoria(conv(S, 'SinIniciar'), ahora)).toBe('proximas');
    expect(grupoConvocatoria(conv(S, 'EnCurso', '2026-12-01T21:00:00Z'), ahora)).toBe('abiertas');
    expect(grupoConvocatoria(conv(S, 'EnCurso', '2026-12-01T19:00:00Z'), ahora)).toBe('cerradas'); // RF-22: plazo vencido
    expect(grupoConvocatoria(conv(S, 'Finalizado'), ahora)).toBe('cerradas');
  });

  it('indicadores con las cifras reales de la lista y filtros por estado', () => {
    const lista = [conv('a1111111-1111-4111-8111-111111111111', 'EnCurso'), conv('b1111111-1111-4111-8111-111111111111', 'SinIniciar'),
      conv('c1111111-1111-4111-8111-111111111111', 'Finalizado')];
    const t = crear({ convocatorias: () => of(lista) });
    const cifras = Array.from(t.raiz.querySelectorAll('[data-prueba="portal-indicadores"] dd')).map((d) => d.textContent!.trim());
    expect(cifras).toEqual(['3', '1', '1', '1']);
    expect(t.$('portal-sesion')!.textContent).toContain('Sesión de estudiante activa');
    const filtro = Array.from(t.raiz.querySelectorAll('.filtro')).find((b) => b.textContent!.includes('Próximas')) as HTMLButtonElement;
    filtro.click();
    t.f.detectChanges();
    expect(t.raiz.querySelectorAll('[data-prueba="portal-convocatoria"]').length).toBe(1);
    expect(filtro.getAttribute('aria-pressed')).toBe('true');
  });

  it('cerrar sesión: espera la confirmación del servidor y limpia el estado local y el contexto del visor', () => {
    const cerrar = jasmine.createSpy('cerrarSesion').and.returnValue(of(undefined));
    const t = crear({ convocatorias: () => of([]), cerrarSesion: cerrar });
    const router = TestBed.inject(Router);
    const navegar = spyOn(router, 'navigate').and.resolveTo(true);
    // Registro local de una versión anterior (antes de C2a): se borra igualmente al cerrar sesión.
    sessionStorage.setItem('prisaly.portal.intentos', JSON.stringify({ [S]: I }));
    TestBed.inject(ContextoAcademicoUnreal).actual.set({ idIntento: I, idSesion: S, idCaso: C, tituloCaso: 'Caso' });
    t.$('portal-salir')!.click();
    expect(cerrar).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('prisaly.portal.intentos')).toBeNull();
    expect(TestBed.inject(ContextoAcademicoUnreal).actual()).toBeNull();
    expect(navegar).toHaveBeenCalledWith(['/acceso']);
  });

  it('cerrar sesión: si el servidor no confirma, no aparenta el cierre', () => {
    const t = crear({ convocatorias: () => of([]), cerrarSesion: () => throwError(() => new FalloPortal(503, null)) });
    const navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    t.$('portal-salir')!.click();
    t.f.detectChanges();
    expect(navegar).not.toHaveBeenCalled();
    expect(t.$('portal-aviso')!.textContent).toContain('No se pudo cerrar la sesión');
  });

  it('OBS-01.3: intento vencido en exploración muestra su estado real y no ofrece pasar al cuestionario', () => {
    const ahora = Date.now();
    const vencido = new Date(ahora - 60_000).toISOString();
    const t = crear({
      convocatorias: () => of([conv(S, 'EnCurso')]),
      iniciarOReanudar: () => of({ idIntento: I, estado: 'EnCurso', inicio: null, limiteTemporal: vencido, respuestas: [], ahoraServidor: new Date(ahora).toISOString() }),
      fase: () => of({ idIntento: I, estadoIntento: 'EnCurso', fase: 'EXPLORACION', limiteTemporal: vencido, ahoraServidor: new Date(ahora).toISOString() }),
      narrativa: () => of(NARRATIVA),
    });
    (t.$('portal-entrar') as HTMLButtonElement).click();
    t.f.detectChanges();
    expect(t.$('portal-intento-vencido')!.textContent).toContain('El tiempo máximo de este intento terminó');
    expect((t.$('portal-finalizar-investigacion') as HTMLButtonElement).disabled).toBeTrue();
    expect(t.$('temporizador')!.textContent).toContain('Agotado');
  });

  it('OBS-02.6 (C2a): la tarjeta muestra el estado real del intento según el servidor y no ofrece «continuar» uno finalizado', () => {
    const ahora = new Date().toISOString();
    const t = crear({
      convocatorias: () => of([conv(S, 'EnCurso')]),
      intentosPropios: () => of({ ahoraServidor: ahora, intentos: [{ idConvocatoria: S, idSesion: S, idIntento: I, numeroIntento: 1,
        estado: 'Finalizado', motivoFinalizacion: 'ENTREGA_ESTUDIANTE', fase: null, inicio: ahora, limiteTemporal: ahora, fin: ahora }] }),
      resultado: () => of(null),
    });
    t.f.detectChanges();
    expect(t.$('portal-estado-intento')!.textContent).toContain('Intento 1: finalizado');
    expect(t.$('portal-entrar')!.textContent!.trim()).toBe('Iniciar otro intento');
    expect(sessionStorage.getItem('prisaly.portal.intentos')).toBeNull();
  });

  it('tras R2 desde el simulador reanuda el mismo intento (no crea otro) y abre el cuestionario', () => {
    history.replaceState({ reanudarSesion: S }, '');
    const iniciar = jasmine.createSpy('iniciarOReanudar').and.returnValue(
      of({ idIntento: I, estado: 'EnCurso', inicio: null, limiteTemporal: null, respuestas: [], ahoraServidor: null }));
    const contenido = jasmine.createSpy('contenido').and.returnValue(of({ idIntento: I, idSesion: S, caso: { idCaso: C, titulo: 'Caso QA', historia: null, escenarios: [] } }));
    crear({
      convocatorias: () => of([conv(S, 'EnCurso')]), iniciarOReanudar: iniciar,
      fase: () => of({ idIntento: I, estadoIntento: 'EnCurso', fase: 'CUESTIONARIO' }), contenido,
    });
    history.replaceState(null, '');
    expect(iniciar).toHaveBeenCalledOnceWith(S);
    expect(contenido).toHaveBeenCalledOnceWith(I);
  });

  it('R2 · «Finalizar intento» pide confirmación y avisa de preguntas sin responder; en cuestionario no ofrece el simulador', () => {
    const finalizar = jasmine.createSpy('finalizar').and.returnValue(of(undefined));
    const contenido = {
      idIntento: I, idSesion: S,
      caso: { idCaso: C, titulo: 'Caso QA', historia: 'Historia', desarrolloSituacional: 'Desarrollo del docente', escenarios: [
        { idEscenario: 'e', titulo: 'E', contexto: null, instrucciones: null, orden: 1, preguntas: [
          { idPregunta: 'p1', enunciado: '¿Uno?', orden: 1, opciones: [{ idOpcion: 'o1', texto: 'Sí', orden: 1 }] },
          { idPregunta: 'p2', enunciado: '¿Dos?', orden: 2, opciones: [{ idOpcion: 'o2', texto: 'No', orden: 1 }] }] }] },
    };
    const t = crear({
      convocatorias: () => of([conv(S, 'EnCurso')]),
      iniciarOReanudar: () => of({ idIntento: I, estado: 'EnCurso', inicio: null, limiteTemporal: null, respuestas: [], ahoraServidor: null }),
      fase: () => of({ idIntento: I, estadoIntento: 'EnCurso', fase: 'CUESTIONARIO' }),
      contenido: () => of(contenido), finalizar,
    });
    (t.$('portal-entrar') as HTMLButtonElement).click();
    t.f.detectChanges();
    expect(t.$('portal-desarrollo')!.textContent).toContain('Desarrollo del docente');
    expect(t.$('portal-simulador')).toBeNull();
    expect(t.$('portal-investigacion-cerrada')).toBeTruthy();
    (t.$('portal-finalizar') as HTMLButtonElement).click();
    t.f.detectChanges();
    expect(finalizar).not.toHaveBeenCalled();
    expect(t.$('portal-confirmar-finalizar-intento')!.textContent).toContain('Tienes 2 preguntas sin responder');
    (t.$('portal-confirmar-finalizar') as HTMLButtonElement).click();
    t.f.detectChanges();
    expect(finalizar).toHaveBeenCalledOnceWith(I);
  });
});
