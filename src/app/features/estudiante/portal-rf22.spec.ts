import { API_F1_POR_DEFECTO } from './portal-api-f1.testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { VISOR_QA_HABILITADO } from '../simulador/unreal/acceso-simulador';
import { SESION_VISUAL_UNREAL } from '../simulador/unreal/configuracion-unreal';
import { PortalEstudiante, mensajePortal, plazoVencido } from './portal-estudiante';
import { ConvocatoriaEstudiante, FalloPortal, PortalEstudianteApi } from './portal-estudiante.api';

const S = '33333333-3333-4333-8333-333333333333';
const I = '11111111-1111-4111-8111-111111111111';
const FIN = '2026-12-01T19:27:31Z';
const T_FIN = Date.parse(FIN);
const conv = (estadoSesion: string, finPrevisto: string | null = FIN): ConvocatoriaEstudiante => ({
  idConvocatoria: S, idSesion: S, idCaso: S, estadoSesion, inicioPrevisto: '2026-12-01T11:28:00Z', finPrevisto,
  tiempoMaximoParticipacionSegundos: 1800,
});

/** DC-CIERRE-INTEGRAL-01-R2 · RF-22 en el portal: disponibilidad académica frente a estado administrativo. */
describe('RF-22 · plazoVencido', () => {
  // DC-SIM-UX-03-R1: sin intentos recordados por pruebas anteriores (el portal consulta su estado).
  beforeEach(() => sessionStorage.removeItem('prisaly.portal.intentos'));
  it('solo una sesión EnCurso con ahora >= finPrevisto está vencida (límite exacto incluido)', () => {
    expect(plazoVencido(conv('EnCurso'), T_FIN - 1)).toBeFalse();
    expect(plazoVencido(conv('EnCurso'), T_FIN)).toBeTrue(); // M5: el inicio exige inicio < finPrevisto
    expect(plazoVencido(conv('EnCurso'), T_FIN + 60_000)).toBeTrue();
    expect(plazoVencido(conv('SinIniciar'), T_FIN + 60_000)).toBeFalse();
    expect(plazoVencido(conv('Finalizado'), T_FIN + 60_000)).toBeFalse();
    expect(plazoVencido(conv('EnCurso', null), T_FIN + 60_000)).toBeFalse();
  });

  it('mensajes veraces: el 403 solo se atribuye al plazo cuando venció; repetición con mensaje propio', () => {
    const noAutorizado = new FalloPortal(403, 'INICIO_NO_AUTORIZADO');
    expect(mensajePortal(noAutorizado, true)).toContain('El plazo de esta sesión terminó');
    expect(mensajePortal(noAutorizado)).not.toContain('todavía no está abierta');
    expect(mensajePortal(noAutorizado)).toContain('Consulta con tu docente');
    expect(mensajePortal(new FalloPortal(409, 'REPETICION_NO_HABILITADA'))).toContain('no ha habilitado un nuevo intento');
    expect(mensajePortal(new FalloPortal(403, 'FORBIDDEN'))).toBe('No tienes acceso a esta sesión.');
  });
});

describe('RF-22 · tarjetas del portal', () => {
  // DC-SIM-UX-03-R1: sin intentos recordados por pruebas anteriores (el portal consulta su estado).
  beforeEach(() => sessionStorage.removeItem('prisaly.portal.intentos'));
  function crear(lista: ConvocatoriaEstudiante[], iniciar: () => unknown) {
    const api = {
      intento: () => of({ idIntento: I, estado: 'EnCurso', inicio: null, limiteTemporal: null, respuestas: [], ahoraServidor: null }),
      convocatorias: () => of(lista),
      iniciarOReanudar: jasmine.createSpy('iniciarOReanudar').and.callFake(iniciar),
      fase: () => of({ idIntento: I, estadoIntento: 'EnCurso', fase: 'SIN_FASES' }),
      contenido: () => of({ idIntento: I, idSesion: S, caso: { idCaso: S, titulo: 'Caso', historia: null, escenarios: [] } }),
    };
    TestBed.configureTestingModule({
      imports: [PortalEstudiante],
      providers: [provideRouter([]), { provide: VISOR_QA_HABILITADO, useValue: false },
        { provide: PortalEstudianteApi, useValue: { ...API_F1_POR_DEFECTO, ...api } }, { provide: SESION_VISUAL_UNREAL, useValue: null }],
    });
    const f = TestBed.createComponent(PortalEstudiante);
    const c = f.componentInstance as unknown as { ahora: { set(v: number): void } };
    const raiz = f.nativeElement as HTMLElement;
    const $ = (sel: string) => raiz.querySelector(`[data-prueba="${sel}"]`) as HTMLElement | null;
    return { f, c, api, raiz, $ };
  }

  it('sesión abierta y vigente: «Disponible» e «Iniciar o continuar»; al vencer con el portal abierto cambia sola', () => {
    const t = crear([conv('EnCurso')], () => of(null));
    t.c.ahora.set(T_FIN - 1000);
    t.f.detectChanges();
    expect(t.$('portal-estado-sesion')!.textContent!.trim()).toBe('Disponible');
    expect(t.$('portal-entrar')).not.toBeNull();
    expect(t.$('portal-retomar')).toBeNull();
    t.c.ahora.set(T_FIN); // el reloj de presentación avanza sin recargar
    t.f.detectChanges();
    expect(t.$('portal-estado-sesion')!.textContent!.trim()).toBe('Cerrada');
    expect(t.$('portal-entrar')).toBeNull();
    expect(t.$('portal-plazo-vencido')!.textContent).toContain('puedes retomar tu intento');
    expect(t.$('portal-retomar')).not.toBeNull();
  });

  it('plazo vencido con intento existente: el Backend lo reanuda y se abre', () => {
    const intento = { idIntento: I, estado: 'EnCurso', inicio: null, limiteTemporal: null, respuestas: [], ahoraServidor: null };
    const t = crear([conv('EnCurso', '2020-01-01T00:00:00Z')], () => of(intento));
    t.f.detectChanges();
    (t.$('portal-retomar') as HTMLButtonElement).click();
    t.f.detectChanges();
    expect(t.api.iniciarOReanudar).toHaveBeenCalledOnceWith(S);
    expect(t.$('portal-finalizar')).not.toBeNull(); // contenido del intento reanudado (SIN_FASES)
  });

  it('plazo vencido sin intento: el 403 del Backend se explica como plazo terminado', () => {
    const t = crear([conv('EnCurso', '2020-01-01T00:00:00Z')], () => throwError(() => new FalloPortal(403, 'INICIO_NO_AUTORIZADO')));
    t.f.detectChanges();
    (t.$('portal-retomar') as HTMLButtonElement).click();
    t.f.detectChanges();
    expect(t.$('portal-aviso')!.textContent).toContain('El plazo de esta sesión terminó');
  });

  it('repetición rechazada y 403 en sesión vigente: mensajes específicos, nunca «todavía no está abierta»', () => {
    const t = crear([conv('EnCurso', '2099-01-01T00:00:00Z')], () => throwError(() => new FalloPortal(409, 'REPETICION_NO_HABILITADA')));
    t.f.detectChanges();
    (t.$('portal-entrar') as HTMLButtonElement).click();
    t.f.detectChanges();
    expect(t.$('portal-aviso')!.textContent).toContain('no ha habilitado un nuevo intento');
    t.api.iniciarOReanudar.and.returnValue(throwError(() => new FalloPortal(403, 'INICIO_NO_AUTORIZADO')));
    (t.$('portal-entrar') as HTMLButtonElement).click();
    t.f.detectChanges();
    expect(t.$('portal-aviso')!.textContent).not.toContain('todavía no está abierta');
    expect(t.$('portal-aviso')!.textContent).toContain('Consulta con tu docente');
  });

  it('sesión programada: sin botón de inicio', () => {
    const t = crear([conv('SinIniciar', '2099-01-01T00:00:00Z')], () => of(null));
    t.f.detectChanges();
    expect(t.$('portal-entrar')).toBeNull();
    expect(t.$('portal-retomar')).toBeNull();
    expect(t.raiz.textContent).toContain('Podrás participar cuando tu docente inicie la sesión.');
  });
});
