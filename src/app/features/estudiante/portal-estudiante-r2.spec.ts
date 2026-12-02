import { API_F1_POR_DEFECTO } from './portal-api-f1.testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { VISOR_QA_HABILITADO } from '../simulador/unreal/acceso-simulador';
import { SESION_VISUAL_UNREAL } from '../simulador/unreal/configuracion-unreal';
import { PortalEstudiante, intervencionesDelGuion } from './portal-estudiante';
import { FalloPortal, NarrativaIntentoM5, PortalEstudianteApi } from './portal-estudiante.api';

const I = '11111111-1111-4111-8111-111111111111';
const S = '33333333-3333-4333-8333-333333333333';
const C = '44444444-4444-4444-8444-444444444444';
const NARRATIVA = {
  idIntento: I, idGuion: '22222222-2222-4222-8222-222222222222', version: 1, hashDefinicion: 'a'.repeat(64),
  definicion: {
    formato: 'prisaly-guion-1', inicio: 'hospital',
    espacios: [{ idEspacio: 'hospital', titulo: 'Hospital', recursoVisual: 'edificio:hospital' }],
    personajes: [{ idPersonaje: 'doctor', nombre: 'Dra. Rivas', rol: 'Médica de guardia', recursoVisual: 'npc:hosp-npc-doctor' }],
    intervenciones: [{ idIntervencion: 'saludo', idEspacio: 'hospital', idPersonaje: 'doctor',
      dialogos: [{ idPersonaje: 'doctor', texto: 'Buenos días, cuénteme qué ocurrió.' }] }],
  },
} as unknown as NarrativaIntentoM5;
const CONTENIDO = { idIntento: I, idSesion: S, caso: { idCaso: C, titulo: 'Caso QA', historia: null, escenarios: [] } };
const CONVOCATORIA = { idConvocatoria: S, idSesion: S, idCaso: C, estadoSesion: 'EnCurso', inicioPrevisto: null, finPrevisto: null,
  tiempoMaximoParticipacionSegundos: 1800 };

/** DC-DIA-INTEGRACION-03 · R2 en el portal: P2 → P1 → «Finalizar investigación» (P3) → contenido. */
describe('Portal estudiantil · fases del intento (R2)', () => {
  // DC-SIM-UX-03-R1: sin intentos recordados por pruebas anteriores (el portal consulta su estado).
  beforeEach(() => sessionStorage.removeItem('prisaly.portal.intentos'));
  function crear(fase: () => unknown) {
    const api = {
      intento: () => of({ idIntento: I, estado: 'EnCurso', inicio: null, limiteTemporal: null, respuestas: [], ahoraServidor: null }),
      convocatorias: () => of([CONVOCATORIA]),
      iniciarOReanudar: () => of({ idIntento: I, estado: 'EnCurso', inicio: null, limiteTemporal: null, respuestas: [], ahoraServidor: null }),
      fase: jasmine.createSpy('fase').and.callFake(fase),
      narrativa: jasmine.createSpy('narrativa').and.returnValue(of(NARRATIVA)),
      iniciarCuestionario: jasmine.createSpy('iniciarCuestionario').and.returnValue(
        of({ idIntento: I, fechaInicioCuestionario: '2026-11-30T20:00:00Z', yaIniciado: false })),
      contenido: jasmine.createSpy('contenido').and.returnValue(of(CONTENIDO)),
    };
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
    const $ = (sel: string) => raiz.querySelector(`[data-prueba="${sel}"]`) as HTMLButtonElement | null;
    const clic = (sel: string) => { $(sel)!.click(); f.detectChanges(); };
    clic('portal-entrar');
    return { api, raiz, $, clic, f };
  }

  it('EXPLORACION: muestra el guion fijado y no pide preguntas hasta confirmar la transición', () => {
    const t = crear(() => of({ idIntento: I, estadoIntento: 'EnCurso', fase: 'EXPLORACION' }));
    expect(t.api.narrativa).toHaveBeenCalledOnceWith(I);
    expect(t.api.contenido).not.toHaveBeenCalled();
    expect(t.$('portal-exploracion')).not.toBeNull();
    expect(t.raiz.textContent).toContain('Buenos días, cuénteme qué ocurrió.');
    expect(t.raiz.querySelector('[data-prueba="portal-pregunta"]')).toBeNull();

    t.clic('portal-finalizar-investigacion'); // primero pide confirmación
    expect(t.api.iniciarCuestionario).not.toHaveBeenCalled();
    expect(t.$('portal-confirmar-investigacion')).not.toBeNull();

    t.clic('portal-confirmar-finalizar-investigacion');
    expect(t.api.iniciarCuestionario).toHaveBeenCalledOnceWith(I);
    expect(t.api.contenido).toHaveBeenCalledOnceWith(I);
    expect(t.$('portal-exploracion')).toBeNull();
    expect(t.$('portal-finalizar')).not.toBeNull();
  });

  it('cancelar la confirmación deja al estudiante investigando', () => {
    const t = crear(() => of({ idIntento: I, estadoIntento: 'EnCurso', fase: 'EXPLORACION' }));
    t.clic('portal-finalizar-investigacion');
    (t.raiz.querySelector('[data-prueba="portal-confirmar-investigacion"] button.secundario') as HTMLButtonElement).click();
    t.f.detectChanges();
    expect(t.api.iniciarCuestionario).not.toHaveBeenCalled();
    expect(t.$('portal-confirmar-investigacion')).toBeNull();
  });

  it('SIN_FASES (caso tradicional): va directo al contenido, sin narrativa ni P3', () => {
    const t = crear(() => of({ idIntento: I, estadoIntento: 'EnCurso', fase: 'SIN_FASES' }));
    expect(t.api.contenido).toHaveBeenCalledOnceWith(I);
    expect(t.api.narrativa).not.toHaveBeenCalled();
    expect(t.$('portal-finalizar-investigacion')).toBeNull();
  });

  it('servidor sin fases (P2 404): conserva el recorrido tradicional', () => {
    const t = crear(() => throwError(() => new FalloPortal(404, null)));
    expect(t.api.contenido).toHaveBeenCalledOnceWith(I);
    expect(t.api.narrativa).not.toHaveBeenCalled();
  });

  it('un P3 rechazado (límite vencido) se explica y no muestra preguntas', () => {
    const t = crear(() => of({ idIntento: I, estadoIntento: 'EnCurso', fase: 'EXPLORACION' }));
    t.api.iniciarCuestionario.and.returnValue(throwError(() => new FalloPortal(409, 'LIMITE_TEMPORAL_VENCIDO')));
    t.clic('portal-finalizar-investigacion');
    t.clic('portal-confirmar-finalizar-investigacion');
    expect(t.api.contenido).not.toHaveBeenCalled();
    expect(t.raiz.textContent).toContain('El tiempo máximo del intento terminó.');
  });
});

describe('intervencionesDelGuion', () => {
  // DC-SIM-UX-03-R1: sin intentos recordados por pruebas anteriores (el portal consulta su estado).
  beforeEach(() => sessionStorage.removeItem('prisaly.portal.intentos'));
  it('resuelve espacio y personaje de cada intervención', () => {
    expect(intervencionesDelGuion(NARRATIVA)).toEqual([{
      id: 'saludo', espacio: 'Hospital', personaje: 'Dra. Rivas', rol: 'Médica de guardia',
      lineas: [{ quien: 'Dra. Rivas', texto: 'Buenos días, cuénteme qué ocurrió.' }],
    }]);
  });
});
