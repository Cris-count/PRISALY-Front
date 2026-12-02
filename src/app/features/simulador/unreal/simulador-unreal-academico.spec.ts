import { API_F1_POR_DEFECTO } from '../../estudiante/portal-api-f1.testing';
import { provideRouter, Router } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CasosM3Api } from '../../academico/casos-m3.api';
import { FalloPortal, NarrativaIntentoM5, PortalEstudianteApi } from '../../estudiante/portal-estudiante.api';
import type { GuionM3 } from '../narrativa/adaptador-guion-m3';
import type { GuionNarrativo } from '../narrativa/narrativa.models';
import { ContextoAcademicoUnreal } from './acceso-simulador';
import { SESION_VISUAL_UNREAL, SesionVisualUnreal } from './configuracion-unreal';
import { CARGAR_ESQUEMAS_UNREAL, cargarEsquemasBrowser } from './protocolo/cargar-esquemas-browser';
import { Esquemas, Mensaje, validarObjeto } from './protocolo/validador-mensaje';
import { FABRICA_REPRODUCTOR_UNREAL, FabricaReproductorUnreal, ReproductorUnreal } from './reproductor-unreal';
import { RETARDOS_RECONEXION_UNREAL, SimuladorUnrealPage } from './simulador-unreal-page';
import { CanalPixelStreaming, TransportePixelStreaming } from './transporte-pixel-streaming';

/** CB-07 (DC-CB-AVANCE-08): en modo estudiante el visor usa la narrativa FIJADA en el intento (M5), nunca M3 ni la demo. */
describe('SimuladorUnrealPage — modo académico del estudiante (CB-07)', () => {
  const CONTEXTO = {
    idIntento: '7c1e2f3a-4b5c-4d6e-8f70-81a2b3c4d5e6', idSesion: '8d2f3a4b-5c6d-4e7f-8a81-92b3c4d5e6f7',
    idCaso: '9e3a4b5c-6d7e-4f80-9b92-a3c4d5e6f708', tituloCaso: 'Caso de validación CB-07',
  };
  const asignacion: SesionVisualUnreal = {
    urlSenalizacion: 'ws://127.0.0.1:8888', streamerId: 'instancia-prueba', sesion: 'sesion-prueba-0001', casoId: 'caso-demo-01',
  };
  const GUION: GuionM3 = {
    formato: 'prisaly-guion-1', inicio: 'hospital',
    espacios: [
      { idEspacio: 'hospital', titulo: 'Hospital', recursoVisual: 'edificio:hospital' },
      { idEspacio: 'comisaria', titulo: 'Comisaría', recursoVisual: 'edificio:comisaria' }],
    personajes: [
      { idPersonaje: 'dr-martinez', nombre: 'Dr. Martínez', recursoVisual: 'npc:hosp-npc-doctor' },
      { idPersonaje: 'oficial-rios', nombre: 'Oficial Ríos', recursoVisual: 'npc:pol-npc-oficial' }],
    intervenciones: [
      { idIntervencion: 'medico', idEspacio: 'hospital', idPersonaje: 'dr-martinez', dialogos: [{ idPersonaje: 'dr-martinez', texto: 'Texto publicado del médico.' }] },
      { idIntervencion: 'oficial', idEspacio: 'comisaria', idPersonaje: 'oficial-rios', dialogos: [{ idPersonaje: 'oficial-rios', texto: 'Texto publicado del oficial.' }] }],
  };
  const narrativa = (definicion: GuionM3 = GUION): NarrativaIntentoM5 => ({
    idIntento: CONTEXTO.idIntento, idGuion: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', version: 3, hashDefinicion: 'b'.repeat(64), definicion,
  });
  let esquemas: Esquemas;
  beforeAll(async () => { esquemas = await cargarEsquemasBrowser(); });

  /** P2 del intento en exploración y dentro de su límite (el reloj y R2 desde el simulador la necesitan). */
  const FASE = () => ({
    idIntento: CONTEXTO.idIntento, estadoIntento: 'EnCurso' as const, fase: 'EXPLORACION' as const,
    fechaInicioExploracion: new Date(Date.now() - 60_000).toISOString(), fechaInicioCuestionario: null,
    limiteTemporal: new Date(Date.now() + 3_600_000).toISOString(), ahoraServidor: new Date().toISOString(),
  });

  function preparar(portalParcial: Partial<PortalEstudianteApi> & Pick<PortalEstudianteApi, 'narrativa'>, retardos?: readonly number[]) {
    const portal = {
      fase: jasmine.createSpy('fase').and.callFake(() => of(FASE())),
      iniciarCuestionario: jasmine.createSpy('iniciarCuestionario'),
      ...portalParcial,
    } as unknown as PortalEstudianteApi;
    let responder!: (texto: string) => void;
    let numero = 1;
    const canal: jasmine.SpyObj<CanalPixelStreaming> = jasmine.createSpyObj('PixelStreaming',
      ['emitUIInteraction', 'addResponseEventListener', 'removeResponseEventListener', 'disconnect']);
    canal.addResponseEventListener.and.callFake((_n, receptor) => { responder = receptor; });
    let contextoUnreal: string | null = null;
    const sobreUnreal = () => (contextoUnreal ? { contexto: contextoUnreal } : {});
    canal.emitUIInteraction.and.callFake((descriptor) => {
      const orden = descriptor as Mensaje;
      if (orden.tipo === 'caso.configurar') contextoUnreal = orden.datos['idContextoVisual'] as string;
      queueMicrotask(() => responder(JSON.stringify({
        v: 1, tipo: 'orden.ack', id: `u-${String(++numero).padStart(6, '0')}`, correlacion: orden.id,
        sesion: asignacion.sesion, ts: 1, origen: 'unreal', ...sobreUnreal(), datos: {},
      })));
      return true;
    });
    let informar: Parameters<FabricaReproductorUnreal>[2] = () => {};
    let transporte: TransportePixelStreaming | null = null;
    const fabrica = jasmine.createSpy('fabrica').and.callFake(async (_c: unknown, _a: unknown, callback: typeof informar) => {
      informar = callback;
      const t = (transporte = new TransportePixelStreaming(canal));
      return { transporte: t, conectar: () => t.abrir(), reproducir: () => {}, permitirEntrada: () => {}, cerrar: () => t.cerrar() } as ReproductorUnreal;
    });
    const m3 = { narrativa: jasmine.createSpy('narrativaM3') };
    TestBed.configureTestingModule({
      imports: [SimuladorUnrealPage],
      providers: [
        provideRouter([]),
        { provide: SESION_VISUAL_UNREAL, useValue: asignacion },
        { provide: CARGAR_ESQUEMAS_UNREAL, useValue: async () => esquemas },
        { provide: FABRICA_REPRODUCTOR_UNREAL, useValue: fabrica },
        { provide: PortalEstudianteApi, useValue: { ...API_F1_POR_DEFECTO, ...portal } },
        { provide: CasosM3Api, useValue: m3 },
        ...(retardos ? [{ provide: RETARDOS_RECONEXION_UNREAL, useValue: retardos }] : []),
      ],
    });
    TestBed.inject(ContextoAcademicoUnreal).actual.set(CONTEXTO);
    const fixture = TestBed.createComponent(SimuladorUnrealPage);
    fixture.detectChanges();
    const pagina = fixture.componentInstance;
    const mundoListo = async (pg: SimuladorUnrealPage = pagina) => {
      responder(JSON.stringify({ v: 1, tipo: 'mundo.listo', id: `u-${String(++numero).padStart(6, '0')}`, correlacion: null,
        sesion: asignacion.sesion, ts: 1, origen: 'unreal', ...sobreUnreal(), datos: { versionContenido: 'prototipo-0.1.2' } }));
      for (let i = 0; i < 40 && !pg.sesionIniciada() && !pg.error(); i++) await new Promise((r) => setTimeout(r, 25));
    };
    const enviados = () => canal.emitUIInteraction.calls.allArgs().map(([m]) => m as Mensaje);
    const guiones = () => (pagina.hospital as unknown as { guionesCaso: ReadonlyMap<string, GuionNarrativo> | null }).guionesCaso;
    /** Caída del canal tal como la notifica el reproductor (dataChannelClose / webRtcDisconnected). */
    const caer = () => { transporte?.notificarDesconexion(); informar('desconectado'); };
    const video = () => informar('video-listo');
    return { pagina, mundoListo, enviados, guiones, m3, fabrica, caer, video, fixture };
  }

  it('lee la narrativa fijada de M5 (no M3) y configura MUNDO-24 sin identificadores académicos', async () => {
    const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) };
    const p = preparar(portal);
    await p.pagina.conectar();
    await p.mundoListo();
    expect(portal.narrativa).toHaveBeenCalledOnceWith(CONTEXTO.idIntento);
    expect(p.m3.narrativa).not.toHaveBeenCalled();
    const configurar = p.enviados().find((m) => m.tipo === 'caso.configurar')!;
    expect(configurar.datos['edificiosHabilitados']).toEqual(['hospital_entrada', 'policia_entrada']);
    expect(configurar.datos['npcsActivos']).toEqual(['hosp-npc-doctor', 'pol-npc-oficial']);
    expect(validarObjeto(esquemas, configurar).ok).toBeTrue();
    const texto = JSON.stringify(p.enviados());
    for (const id of [CONTEXTO.idIntento, CONTEXTO.idSesion, CONTEXTO.idCaso, 'Dr. Martínez']) expect(texto).not.toContain(id);
    expect([...p.guiones()!.keys()].sort()).toEqual(['hosp-npc-doctor', 'pol-npc-oficial']);
    expect(p.guiones()!.get('hosp-npc-doctor')!.escenas[0].dialogos.map((d) => d.texto)).toEqual(['Texto publicado del médico.']);
    expect(p.pagina.sesionIniciada()).toBeTrue();
    p.pagina.desconectar();
  });

  it('FE-UX-09 (R07-IMP): se presenta como recorrido del caso y solo ofrece caminar a los edificios habilitados', async () => {
    const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) };
    const p = preparar(portal);
    expect(p.pagina.esRecorridoAcademico).toBeTrue();
    await p.pagina.conectar();
    await p.mundoListo();
    const zonas = p.pagina.destinosDisponibles().map((d) => d.zonaId);
    expect(zonas).toContain('hospital_entrada');
    expect(zonas).toContain('policia_entrada');
    expect(zonas).not.toContain('fiscalia_entrada');
    expect(zonas.length).toBe(3); // dos edificios del caso + Plaza Central
    p.pagina.desconectar();
  });

  it('DC-FE-SIM-UX-02: lugares y contador del caso solo tras confirmarlo; nunca los interiores de la demostración', async () => {
    const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) };
    const p = preparar(portal);
    const raiz = p.fixture.nativeElement as HTMLElement;
    expect(raiz.querySelector('[data-prueba="lugares-pendientes"]')).toBeTruthy();
    expect(raiz.querySelector('[data-prueba="contador-conversaciones"]')!.textContent!.trim()).toBe('Al confirmar el caso');
    expect(raiz.querySelector('[data-prueba="modo"]')!.textContent!.trim()).toBe('Recorrido de tu caso');
    await p.pagina.conectar();
    await p.mundoListo();
    p.fixture.detectChanges();
    const lugares = Array.from(raiz.querySelectorAll('.lugar h3')).map((h) => h.textContent!.trim());
    expect(lugares).toEqual(['Hospital Central', 'Comisaría Sectorial']);
    expect(raiz.textContent).toContain('Dr. Martínez');
    expect(raiz.textContent).not.toContain('Paciente (demostración)');
    expect(raiz.querySelector('[data-prueba="contador-conversaciones"]')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('0 de 2 terminadas');
    p.pagina.desconectar();
  });

  it('al reconectar vuelve a pedir la narrativa del intento y reutiliza el contexto visual', async () => {
    const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) };
    const p = preparar(portal);
    await p.pagina.conectar();
    await p.mundoListo();
    const primero = p.enviados().find((m) => m.tipo === 'caso.configurar')!;
    p.pagina.desconectar();
    await p.pagina.conectar();
    await p.mundoListo();
    const configuraciones = p.enviados().filter((m) => m.tipo === 'caso.configurar');
    expect(portal.narrativa).toHaveBeenCalledTimes(2);
    expect(configuraciones[1].contexto).toBe(primero.contexto);
    expect(TestBed.inject(ContextoAcademicoUnreal).aplicado?.idIntento).toBe(CONTEXTO.idIntento);
    p.pagina.desconectar();
  });

  it('RV-11.3: al volver a entrar desde el portal (página nueva) abre un contexto visual nuevo y no queda bloqueado', async () => {
    const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) };
    const p = preparar(portal);
    await p.pagina.conectar();
    await p.mundoListo();
    const primero = p.enviados().find((m) => m.tipo === 'caso.configurar')!;
    p.fixture.destroy(); // salir del visor (p. ej., «Volver al portal académico») con el recorrido a medias
    TestBed.inject(ContextoAcademicoUnreal).actual.set(CONTEXTO); // el portal vuelve a abrir el mismo intento
    const otra = TestBed.createComponent(SimuladorUnrealPage);
    otra.detectChanges();
    await otra.componentInstance.conectar();
    await p.mundoListo(otra.componentInstance);
    const configuraciones = p.enviados().filter((m) => m.tipo === 'caso.configurar');
    expect(configuraciones.length).toBe(2);
    expect(configuraciones[1].contexto).not.toBe(primero.contexto); // MUNDO-24 reinicia la escena (como con F5)
    expect(TestBed.inject(ContextoAcademicoUnreal).aplicado?.contexto).toBe(configuraciones[1].contexto as string);
    expect(otra.componentInstance.sesionIniciada()).toBeTrue();
    otra.componentInstance.desconectar();
  });

  it('con la exploración cerrada (409) no configura el mundo ni usa diálogos de demostración', async () => {
    const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(throwError(() => new FalloPortal(409, 'EXPLORACION_CERRADA'))) };
    const p = preparar(portal);
    await p.pagina.conectar();
    await p.mundoListo();
    expect(p.enviados().map((m) => m.tipo)).toEqual(['sesion.iniciar']);
    expect(p.pagina.conectado()).toBeFalse();
    expect(p.pagina.error()).toContain('La narrativa de tu intento no está disponible');
    expect(p.guiones()!.size).toBe(0);
  });

  it('rechaza un guion fijado incompatible con el catálogo visual sin aplicarlo', async () => {
    const incompatible: GuionM3 = { ...GUION, personajes: [{ idPersonaje: 'x', nombre: 'X', recursoVisual: 'npc:pol-npc-sargento' }] };
    const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa(incompatible))) };
    const p = preparar(portal);
    await p.pagina.conectar();
    await p.mundoListo();
    expect(p.enviados().some((m) => m.tipo === 'caso.configurar')).toBeFalse();
    expect(p.guiones()!.size).toBe(0);
    expect(p.pagina.error()).toBeTruthy();
  });

  // FE-UX-09 · reconexión automática acotada en el intento académico (candidata; sin cambios de contrato Backend).
  const esperarHasta = async (condicion: () => boolean, limiteMs = 3000) => {
    const inicio = Date.now();
    while (!condicion()) {
      if (Date.now() - inicio > limiteMs) throw new Error('Condición no alcanzada');
      await new Promise((r) => setTimeout(r, 5));
    }
  };

  it('reconexión automática: vuelve a leer la narrativa del intento y conserva el contexto visual sin duplicar órdenes', async () => {
    const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) };
    const p = preparar(portal, [5, 5, 5]);
    await p.pagina.conectar();
    await p.mundoListo();
    const primero = p.enviados().find((m) => m.tipo === 'caso.configurar')!;
    const n0 = p.enviados().length;
    p.caer();
    p.caer(); // segundo aviso del mismo reproductor (webRtcDisconnected tras dataChannelClose)
    expect(p.pagina.reintento()).toEqual({ intento: 1, total: 3 });
    await esperarHasta(() => p.fabrica.calls.count() === 2);
    await p.mundoListo();
    p.video();
    await esperarHasta(() => p.pagina.reintento() === null);
    expect(p.pagina.estado()).toBe('Conexión recuperada. Sesión visual confirmada.');
    const nuevas = p.enviados().slice(n0);
    expect(nuevas.filter((m) => m.tipo === 'sesion.iniciar').length).toBe(1);
    expect(nuevas.filter((m) => m.tipo === 'caso.configurar').length).toBe(1);
    expect(nuevas.find((m) => m.tipo === 'caso.configurar')!.contexto).toBe(primero.contexto);
    expect(portal.narrativa).toHaveBeenCalledTimes(2);
    expect(portal.narrativa.calls.allArgs().every(([id]) => id === CONTEXTO.idIntento)).toBeTrue();
    expect(p.fabrica).toHaveBeenCalledTimes(2);
    expect(p.pagina.sesionIniciada()).toBeTrue();
    p.pagina.desconectar();
  });

  for (const [estado, codigo, motivo] of [
    [401, null, 'sesión expirada'],
    [403, 'PARTICIPACION_REVOCADA', 'acceso revocado'],
    [409, 'EXPLORACION_CERRADA', 'intento finalizado'],
  ] as const) {
    it(`reconexión automática con ${motivo} (${estado}): no reintenta, no configura el mundo ni reabre el intento`, async () => {
      const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) };
      const p = preparar(portal, [5, 5, 5]);
      await p.pagina.conectar();
      await p.mundoListo();
      const n0 = p.enviados().length;
      portal.narrativa.and.returnValue(throwError(() => new FalloPortal(estado, codigo)));
      p.caer();
      await esperarHasta(() => p.fabrica.calls.count() === 2);
      await p.mundoListo();
      await esperarHasta(() => p.pagina.error() !== null);
      await new Promise((r) => setTimeout(r, 40));
      expect(p.fabrica).toHaveBeenCalledTimes(2);
      expect(p.pagina.reintento()).toBeNull();
      expect(p.enviados().slice(n0).map((m) => m.tipo)).toEqual(['sesion.iniciar']);
      expect(p.pagina.error()).toContain('La narrativa de tu intento no está disponible');
      expect(p.pagina.conectado()).toBeFalse();
      expect(p.guiones()!.size).toBe(0);
    });
  }

  it('salir al portal (cambio de caso o cierre de sesión) durante la espera anula el reintento', async () => {
    const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) };
    const p = preparar(portal, [30, 30, 30]);
    await p.pagina.conectar();
    await p.mundoListo();
    const navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    p.caer();
    expect(p.pagina.reintento()).not.toBeNull();
    p.pagina.volverAlPortal();
    expect(navegar).toHaveBeenCalledWith(['/estudiante/portal']);
    expect(p.pagina.reintento()).toBeNull();
    expect(TestBed.inject(ContextoAcademicoUnreal).actual()).toBeNull();
    await new Promise((r) => setTimeout(r, 80));
    expect(p.fabrica).toHaveBeenCalledTimes(1);
    expect(portal.narrativa).toHaveBeenCalledTimes(1);
  });

  it('destruir la página (navegación por cierre de sesión) durante la espera limpia el temporizador', async () => {
    const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) };
    const p = preparar(portal, [30, 30, 30]);
    await p.pagina.conectar();
    await p.mundoListo();
    p.caer();
    p.fixture.destroy();
    await new Promise((r) => setTimeout(r, 80));
    expect(p.fabrica).toHaveBeenCalledTimes(1);
    expect(portal.narrativa).toHaveBeenCalledTimes(1);
  });

  describe('DC-SIM-UX-03-R1 · expediente, R2, salida y modo inmersivo', () => {
    const raizDe = (p: ReturnType<typeof preparar>) => p.fixture.nativeElement as HTMLElement;
    const pasar = async (p: ReturnType<typeof preparar>) => {
      await p.fixture.whenStable();
      p.fixture.detectChanges();
    };

    it('OBS-04.7: «Finalizar investigación» confirma y usa P3; después reanuda el mismo intento en el portal', async () => {
      const iniciar = jasmine.createSpy('iniciarCuestionario').and.returnValue(
        of({ idIntento: CONTEXTO.idIntento, fechaInicioCuestionario: new Date().toISOString(), yaIniciado: false }));
      const p = preparar({ narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())), iniciarCuestionario: iniciar });
      const navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      await pasar(p);
      expect(p.pagina.puedeFinalizar()).toBeTrue();
      (raizDe(p).querySelector('[data-prueba="finalizar-investigacion"]') as HTMLButtonElement).click();
      await pasar(p);
      const dialogo = raizDe(p).querySelector('[data-prueba="confirmacion-finalizar"]') as HTMLElement;
      expect(dialogo.textContent).toContain('No podrás volver a la fase de investigación de este intento');
      expect(iniciar).not.toHaveBeenCalled();
      (dialogo.querySelector('button.principal') as HTMLButtonElement).click();
      await pasar(p);
      expect(iniciar).toHaveBeenCalledOnceWith(CONTEXTO.idIntento);
      expect(navegar).toHaveBeenCalledWith(['/estudiante/portal'], { state: { reanudarSesion: CONTEXTO.idSesion } });
    });

    it('OBS-01.3: si M5 rechaza R2 por límite vencido se informa el motivo real y no se navega', async () => {
      const iniciar = jasmine.createSpy('iniciarCuestionario').and.returnValue(
        throwError(() => new FalloPortal(409, 'LIMITE_TEMPORAL_VENCIDO')));
      const p = preparar({ narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())), iniciarCuestionario: iniciar });
      const navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      await pasar(p);
      p.pagina.pedirFinalizar();
      p.pagina.finalizarInvestigacion();
      await pasar(p);
      expect(p.pagina.errorFinalizar()).toBe('El tiempo máximo del intento terminó.');
      expect(raizDe(p).querySelector('[data-prueba="confirmacion-finalizar"] [role="alert"]')).toBeTruthy();
      expect(navegar).not.toHaveBeenCalled();
    });

    it('OBS-04.8: volver al portal advierte antes de salir y solo sale al confirmar', async () => {
      const p = preparar({ narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) });
      const navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      await pasar(p);
      (raizDe(p).querySelector('[data-prueba="volver-portal"]') as HTMLButtonElement).click();
      await pasar(p);
      const aviso = raizDe(p).querySelector('[data-prueba="confirmacion-salir"]') as HTMLElement;
      expect(aviso.textContent).toContain('no finaliza tu intento');
      expect(aviso.textContent).toContain('no se guarda en el servidor');
      expect(navegar).not.toHaveBeenCalled();
      (aviso.querySelector('button.principal') as HTMLButtonElement).click();
      expect(navegar).toHaveBeenCalledWith(['/estudiante/portal']);
    });

    it('OBS-05: el expediente muestra escenarios y personajes del guion fijado, sin diálogos', async () => {
      const portal = { narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) };
      const p = preparar(portal);
      await pasar(p);
      p.pagina.mostrar('caso');
      await pasar(p);
      expect(portal.narrativa).toHaveBeenCalledOnceWith(CONTEXTO.idIntento);
      const exp = raizDe(p).querySelector('app-expediente-caso-unreal') as HTMLElement;
      expect(exp.querySelector('[data-prueba="expediente-titulo"]')!.textContent).toContain(CONTEXTO.tituloCaso);
      expect(exp.querySelector('[data-prueba="expediente-escenarios"]')!.textContent).toContain('Comisaría');
      expect(exp.querySelector('[data-prueba="expediente-personajes"]')!.textContent).toContain('Dr. Martínez');
      expect(exp.textContent).not.toContain('Texto publicado del médico.');
      expect(exp.querySelector('[data-prueba="expediente-intento"]')).toBeTruthy();
    });

    it('OBS-04.1/04.3: pantalla completa sobre el mismo contenedor; salir vuelve al modo académico sin desconectar', async () => {
      const p = preparar({ narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) });
      await pasar(p);
      const raiz = raizDe(p).querySelector('.sim') as HTMLElement;
      const pedir = spyOn(raiz, 'requestFullscreen').and.resolveTo();
      let activo: Element | null = null;
      spyOnProperty(document, 'fullscreenElement').and.callFake(() => activo);
      const salir = spyOn(document, 'exitFullscreen').and.callFake(async () => {
        activo = null;
        document.dispatchEvent(new Event('fullscreenchange'));
      });
      (raizDe(p).querySelector('[data-prueba="pantalla-completa"]') as HTMLButtonElement).click();
      expect(pedir).toHaveBeenCalledTimes(1);
      activo = raiz;
      document.dispatchEvent(new Event('fullscreenchange'));
      await pasar(p);
      expect(raiz.classList).toContain('inmersivo');
      expect(p.pagina.panelAbierto()).toBeFalse();
      expect(p.fabrica).not.toHaveBeenCalled(); // no se crea otro reproductor
      (raizDe(p).querySelector('[data-prueba="salir-pantalla-completa"]') as HTMLButtonElement).click();
      await pasar(p);
      expect(salir).toHaveBeenCalledTimes(1);
      expect(raiz.classList).not.toContain('inmersivo');
      expect(p.pagina.panelAbierto()).toBeTrue();
    });

    it('si el navegador rechaza la pantalla completa se queda en el modo académico', async () => {
      const p = preparar({ narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) });
      await pasar(p);
      const raiz = raizDe(p).querySelector('.sim') as HTMLElement;
      spyOn(raiz, 'requestFullscreen').and.rejectWith(new TypeError('denegado'));
      p.pagina.alternarPantallaCompleta();
      await pasar(p);
      expect(p.pagina.pantallaCompleta()).toBeFalse();
      expect(p.pagina.avisoPantalla()).toContain('sigues en el modo académico');
      expect(raizDe(p).querySelector('[data-prueba="aviso-pantalla-completa"]')).toBeTruthy();
    });

    it('intento vencido: el simulador no ofrece R2', async () => {
      const vencido = new Date(Date.now() - 1000).toISOString();
      const p = preparar({
        narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())),
        fase: jasmine.createSpy('fase').and.returnValue(of({ idIntento: CONTEXTO.idIntento, estadoIntento: 'EnCurso', fase: 'EXPLORACION',
          limiteTemporal: vencido, ahoraServidor: new Date().toISOString() })),
      });
      await pasar(p);
      expect(p.pagina.puedeFinalizar()).toBeFalse();
      expect(raizDe(p).querySelector('[data-prueba="finalizar-investigacion"]')).toBeNull();
    });


    it('AJ-02: «Conectar ciudad 3D» pide pantalla completa en el mismo clic y conecta aunque el navegador la rechace', async () => {
      const p = preparar({ narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) });
      await pasar(p);
      const raiz = raizDe(p).querySelector('.sim') as HTMLElement;
      const pedir = spyOn(raiz, 'requestFullscreen').and.rejectWith(new TypeError('denegado'));
      const boton = raizDe(p).querySelector('[data-prueba="conectar-inmersivo"]') as HTMLButtonElement;
      expect(boton.textContent!.trim()).toBe('Conectar ciudad 3D');
      boton.click();
      expect(pedir).toHaveBeenCalledTimes(1); // síncrono: antes de cualquier espera
      expect(p.fabrica).toHaveBeenCalledTimes(0); // la conexión arranca después (carga de esquemas)
      for (let i = 0; i < 40 && p.fabrica.calls.count() === 0; i++) await new Promise((r) => setTimeout(r, 25));
      await p.mundoListo();
      await pasar(p);
      expect(p.fabrica).toHaveBeenCalledTimes(1);
      expect(p.pagina.pantallaCompleta()).toBeFalse();
      expect(p.pagina.avisoPantalla()).toContain('Puedes activarla con «Pantalla completa»');
      expect(p.pagina.estado()).not.toContain('pantalla completa'); // no pisa el estado de la conexión
      p.pagina.desconectar();
    });

    it('AJ-02: «Conectar sin pantalla completa» conecta en el modo académico sin pedirla', async () => {
      const p = preparar({ narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) });
      await pasar(p);
      const pedir = spyOn(raizDe(p).querySelector('.sim') as HTMLElement, 'requestFullscreen').and.resolveTo();
      (raizDe(p).querySelector('[data-prueba="conectar-academico"]') as HTMLButtonElement).click();
      expect(pedir).not.toHaveBeenCalled();
      p.pagina.desconectar();
    });

    it('AJ-03: libreta y confirmaciones están dentro del elemento de pantalla completa', async () => {
      const p = preparar({ narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) });
      await pasar(p);
      p.pagina.pedirFinalizar();
      await pasar(p);
      const sim = raizDe(p).querySelector('.sim') as HTMLElement;
      expect(sim.querySelector('[data-prueba="confirmacion-finalizar"]')).toBeTruthy();
      p.pagina.cancelarConfirmacion();
      p.pagina.pedirVolver();
      await pasar(p);
      expect(sim.querySelector('[data-prueba="confirmacion-salir"]')).toBeTruthy();
    });

    it('Libreta en un caso académico: no promete pistas automáticas', async () => {
      const p = preparar({ narrativa: jasmine.createSpy('narrativa').and.returnValue(of(narrativa())) });
      await p.pagina.conectar();
      await p.mundoListo();
      await pasar(p);
      expect(raizDe(p).querySelector('[data-prueba="panel-libreta"]')!.textContent).toContain('no generan pistas automáticas');
      expect(raizDe(p).querySelector('[data-prueba="aviso-progreso"]')!.textContent).toContain('no se guardan en el servidor');
      p.pagina.desconectar();
    });
  });
});
