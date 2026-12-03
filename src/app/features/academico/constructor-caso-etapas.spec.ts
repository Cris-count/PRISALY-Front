import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { signal, Type, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideApiConfig } from '../../core/config/api.config';
import { EstadoSesionPersonal } from '../autenticacion/m1-personal.models';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { provideCapacidadesDc99 } from './capacidades-dc99';
import { By } from '@angular/platform-browser';
import type { CasoContenido } from './casos-m3.api';
import { ConstructorCasoEtapas } from './constructor-caso-etapas';
import { PanelContenidoM3 } from './panel-contenido-m3';
import { PanelPublicacionCaso } from './panel-publicacion-caso';
import {
  coberturaValores,
  EtapaConstructor,
  requisitosPendientes,
} from './requisitos-publicacion';

/**
 * DC-CIERRE-DOCENTE-03 · Publicación con requisitos visibles y constructor por etapas.
 * Todas las respuestas son dobles HTTP; no se toca ningún caso real (tampoco «Hospital»).
 */
const B = '/api-prueba';
const C = '22222222-2222-4222-8222-222222222222';
const E = '33333333-3333-4333-8333-333333333333';
const P1 = '44444444-4444-4444-8444-444444444441';
const P2 = '44444444-4444-4444-8444-444444444442';
const ETAG = '"m3-v2:v1"';
const ETAG2 = '"m3-v2:v2"';

let http: HttpTestingController | undefined;
let estado: WritableSignal<EstadoSesionPersonal>;

const opcion = (id: string, esCorrecta: boolean, orden: number) => ({
  idOpcion: `66666666-6666-4666-8666-66666666666${id}`,
  texto: `Opción ${id}`,
  esCorrecta,
  explicacion: 'Motivo',
  orden,
});

/** Dos preguntas con una opción incorrecta cada una (el estado que impedía publicar). */
const SIN_CORRECTAS = [
  {
    idEscenario: E,
    titulo: 'Urgencias',
    orden: 1,
    preguntas: [
      {
        idPregunta: P1,
        enunciado: 'Primera pregunta',
        orden: 1,
        opciones: [opcion('1', false, 3)],
      },
      {
        idPregunta: P2,
        enunciado: 'Segunda pregunta',
        orden: 2,
        opciones: [opcion('2', false, 3)],
      },
    ],
  },
];
const VALIDO = [
  {
    idEscenario: E,
    titulo: 'Urgencias',
    orden: 1,
    preguntas: [
      {
        idPregunta: P1,
        enunciado: 'Primera pregunta',
        orden: 1,
        opciones: [opcion('1', false, 1), opcion('3', true, 2)],
      },
    ],
  },
];

const caso = (estadoCaso = 'BORRADOR') => ({
  idCaso: C,
  titulo: 'Caso de prueba aislado',
  tiempoEstimadoSegundos: 1800,
  estado: estadoCaso,
});
const contenido = (escenarios: unknown[], estadoCaso = 'BORRADOR') => ({
  ...caso(estadoCaso),
  historia: null,
  desarrolloSituacional: null,
  escenarios,
});
const RUBRICA = {
  idRubrica: '77777777-7777-4777-8777-777777777777',
  nombre: 'Rúbrica',
  descripcion: null,
  puntajeTotal: 5,
  completa: true,
  criterios: [{ id: 'Criterio 1', descripcion: 'Razonamiento', puntaje: 5, ponderacion: null }],
  // DC-CIERRE-AJUSTE-03: M6 exige valor en cada pregunta para evaluar.
  preguntas: [
    { idPregunta: P1, valorPregunta: 2.5, criterio: 'Criterio 1' },
    { idPregunta: P2, valorPregunta: 2.5, criterio: 'Criterio 1' },
  ],
};
/** Rúbrica con criterios pero sin valor por pregunta (el caso «PRUEBA» que bloqueó la evaluación). */
const RUBRICA_SIN_VALORES = { ...RUBRICA, preguntas: [] };
const guion = (estadoGuion: string) => ({
  idGuion: '99999999-9999-4999-8999-999999999999',
  version: 1,
  estado: estadoGuion,
  hashDefinicion: 'a'.repeat(64),
  fechaActualizacion: '2026-12-02T00:00:00Z',
  definicion: { formato: 'prisaly-guion-1', edificios: [], personajes: [] },
});

interface Servidor {
  caso?: object;
  etag?: string;
  contenido?: object;
  rubrica?: object | null;
  narrativa?: object | null;
}

/**
 * Responde a todas las lecturas pendientes del caso según el estado simulado del servidor, incluidas las que se
 * encadenan tras una respuesta (por ejemplo, contenido y rúbrica después de leer el caso).
 */
function responderLecturas(s: Servidor): void {
  for (let ronda = 0; ronda < 5; ronda++) {
    const pendientes = http!.match((r) => r.method === 'GET');
    if (pendientes.length === 0) return;
    pendientes.forEach((req) => responderUna(req, s));
  }
}

function responderUna(req: TestRequest, s: Servidor): void {
  {
    const url = req.request.url;
    if (url === `${B}/v1/casos/${C}`)
      req.flush(s.caso ?? caso(), { headers: { ETag: s.etag ?? ETAG } });
    else if (url === `${B}/v1/casos/${C}/contenido`)
      req.flush(s.contenido ?? contenido(SIN_CORRECTAS), { headers: { ETag: s.etag ?? ETAG } });
    else if (url === `${B}/v1/casos/${C}/rubrica`)
      responder(req, s.rubrica === undefined ? RUBRICA : s.rubrica);
    else if (url === `${B}/v1/casos/${C}/narrativa`)
      responder(
        req,
        s.narrativa === undefined ? { idCaso: C, borrador: null, publicado: null } : s.narrativa,
      );
    else if (url === `${B}/v1/casos`) req.flush({ items: [s.caso ?? caso()] });
    else req.flush({ code: 'NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
  }
}

function responder(req: TestRequest, cuerpo: object | null): void {
  if (cuerpo === null) req.flush({ code: 'NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
  else req.flush(cuerpo, { headers: { ETag: ETAG } });
}

async function montar<T>(tipo: Type<T>, url = `/?caso=${C}`): Promise<ComponentFixture<T>> {
  estado = signal({
    tipo: 'valida',
    identidad: {
      userId: '11111111-1111-4111-8111-111111111111',
      correo: 'docente@example.invalid',
      nombre: 'Docente QA',
      rol: 'DOCENTE',
      permisos: ['CONSULTAR_CASO', 'CREAR_CASO', 'GESTIONAR_SESION'],
      authPrototype: 'TD-M1-AUTH-PROVISIONAL',
    },
  } as EstadoSesionPersonal);
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideApiConfig(B),
      provideRouter([{ path: '**', children: [] }]),
      provideCapacidadesDc99({ listadoCasos: true }),
      { provide: SesionPersonalM1, useValue: { estado } },
    ],
  });
  http = TestBed.inject(HttpTestingController);
  await TestBed.inject(Router).navigateByUrl(url);
  const f = TestBed.createComponent(tipo);
  f.detectChanges();
  return f;
}

const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
const texto = (f: ComponentFixture<unknown>) => el(f).textContent ?? '';
const prueba = (f: ComponentFixture<unknown>, nombre: string) =>
  el(f).querySelector(`[data-prueba="${nombre}"]`) as HTMLElement | null;

describe('DC-CIERRE-DOCENTE-03 constructor y publicación', () => {
  afterEach(() => {
    http?.verify();
    http = undefined;
  });

  describe('DC-CIERRE-DOCENTE-03 requisitos de publicación', () => {
    it('reflejan CasoValidation: preguntas sin correcta y rúbrica ausente', () => {
      const r = requisitosPendientes(contenido(SIN_CORRECTAS) as never, null);
      expect(r.map((x) => x.etapa)).toEqual(['preguntas', 'preguntas', 'rubrica']);
      expect(r[0].texto).toContain(
        'Pregunta 1 «Primera pregunta»: falta marcar la respuesta correcta',
      );
      expect(r[1].idPregunta).toBe(P2);
    });

    it('un caso válido no tiene pendientes', () => {
      expect(requisitosPendientes(contenido(VALIDO) as never, RUBRICA as never)).toEqual([]);
    });

    it('DC-CIERRE-AJUSTE-03: cada pregunta sin valor en la rúbrica bloquea la publicación (M6 PESOS_INCOMPLETOS)', () => {
      const r = requisitosPendientes(contenido(VALIDO) as never, RUBRICA_SIN_VALORES as never);
      expect(r.length).toBe(1);
      expect(r[0].etapa).toBe('rubrica');
      expect(r[0].idPregunta).toBe(P1);
      expect(r[0].texto).toContain('Pregunta 1 «Primera pregunta»: falta su valor en la rúbrica');
      expect(coberturaValores(contenido(VALIDO) as never, RUBRICA_SIN_VALORES as never)).toEqual({
        conValor: 0,
        total: 1,
      });
      expect(coberturaValores(contenido(VALIDO) as never, RUBRICA as never)).toEqual({
        conValor: 1,
        total: 1,
      });
    });

    it('DC-CIERRE-AJUSTE-03: el panel de publicación muestra el valor por pregunta y no permite publicar sin él', async () => {
      const f = await montar(PanelPublicacionCaso);
      responderLecturas({ contenido: contenido(VALIDO), rubrica: RUBRICA_SIN_VALORES });
      f.detectChanges();
      await f.whenStable();
      f.detectChanges();
      expect(texto(f)).toContain('0 de 1 preguntas con valor');
      expect(prueba(f, 'pendientes')?.textContent).toContain('falta su valor en la rúbrica');
      expect((prueba(f, 'publicar-caso') as HTMLButtonElement).disabled).toBeTrue();
    });

    it('un caso sin preguntas lo indica', () => {
      const r = requisitosPendientes(contenido([]) as never, RUBRICA as never);
      expect(r.length).toBe(1);
      expect(r[0].texto).toContain('al menos una pregunta');
    });
  });

  describe('DC-CIERRE-DOCENTE-03 PanelPublicacionCaso (HTTP simulado)', () => {
    it('caso incompleto: señala cada pregunta y no permite solicitar la publicación', async () => {
      const f = await montar(PanelPublicacionCaso);
      responderLecturas({});
      f.detectChanges();
      const pendientes = prueba(f, 'pendientes')!;
      expect(pendientes.textContent).toContain(
        'Pregunta 1 «Primera pregunta»: falta marcar la respuesta correcta',
      );
      expect(pendientes.textContent).toContain('Pregunta 2 «Segunda pregunta»');
      const publicar = prueba(f, 'publicar-caso') as HTMLButtonElement;
      expect(publicar.disabled).toBeTrue();
      publicar.click();
      http!.expectNone(`${B}/v1/casos/${C}/publicar`);
      // Sin códigos HTTP, ETag ni UUID como información principal.
      expect(texto(f)).not.toContain('HTTP');
      expect(texto(f)).not.toContain('ETag');
      expect(texto(f)).not.toContain(C);
      expect(texto(f)).not.toContain(P1);
    });

    it('«Ir a Preguntas y respuestas» lleva a la etapa donde se corrige', async () => {
      const f = await montar(PanelPublicacionCaso);
      const destinos: EtapaConstructor[] = [];
      f.componentInstance.irAEtapa.subscribe((e) => destinos.push(e));
      responderLecturas({ rubrica: null });
      f.detectChanges();
      const botones = [...prueba(f, 'pendientes')!.querySelectorAll('button')];
      botones[0].click();
      botones[botones.length - 1].click();
      expect(destinos).toEqual(['preguntas', 'rubrica']);
    });

    it('caso válido: publica con la versión leída, publica el guion guardado y ofrece programar la sesión', async () => {
      const f = await montar(PanelPublicacionCaso);
      responderLecturas({
        contenido: contenido(VALIDO),
        narrativa: { idCaso: C, borrador: guion('Borrador'), publicado: null },
      });
      f.detectChanges();
      expect(prueba(f, 'listo-publicar')).not.toBeNull();
      (prueba(f, 'publicar-caso') as HTMLButtonElement).click();
      const pub = http!.expectOne({ method: 'POST', url: `${B}/v1/casos/${C}/publicar` });
      expect(pub.request.headers.get('If-Match')).toBe(ETAG);
      pub.flush({ idCaso: C, estado: 'PUBLICADO' }, { headers: { ETag: ETAG2 } });
      // El guion solo se publica después del caso (M3 responde CASO_NO_PUBLICABLE en otro orden).
      http!
        .expectOne({ method: 'POST', url: `${B}/v1/casos/${C}/narrativa/publicar` })
        .flush(guion('Publicado'));
      responderLecturas({
        caso: caso('PUBLICADO'),
        etag: ETAG2,
        contenido: contenido(VALIDO, 'PUBLICADO'),
        narrativa: { idCaso: C, borrador: null, publicado: guion('Publicado') },
      });
      f.detectChanges();
      expect(prueba(f, 'aviso-publicacion')!.textContent).toContain('Caso y guion 3D publicados');
      expect(prueba(f, 'estado-caso')!.textContent).toContain('Publicado');
      expect(prueba(f, 'publicar-caso')).toBeNull();
      const enlace = prueba(f, 'ir-sesiones') as HTMLAnchorElement;
      expect(enlace.getAttribute('href')).toBe(`/dashboard/sesiones?caso=${C}`);
    });

    it('si el servidor rechaza con INCONSISTENT_OPTIONS lo explica sin el genérico ni el código como mensaje', async () => {
      const f = await montar(PanelPublicacionCaso);
      responderLecturas({ contenido: contenido(VALIDO) });
      f.detectChanges();
      (prueba(f, 'publicar-caso') as HTMLButtonElement).click();
      http!
        .expectOne(`${B}/v1/casos/${C}/publicar`)
        .flush({ code: 'INCONSISTENT_OPTIONS' }, { status: 409, statusText: 'Conflict' });
      f.detectChanges();
      const aviso = prueba(f, 'aviso-publicacion')!;
      expect(aviso.textContent).toContain(
        'Cada pregunta necesita exactamente una respuesta correcta',
      );
      expect(aviso.textContent).not.toContain('Actualiza la vista');
      expect(aviso.querySelector('.detalle-tecnico')?.textContent).toContain(
        'INCONSISTENT_OPTIONS',
      );
      http!.expectNone(`${B}/v1/casos/${C}/narrativa/publicar`);
    });

    it('412: vuelve a leer el caso sin reintentar la publicación', async () => {
      const f = await montar(PanelPublicacionCaso);
      responderLecturas({ contenido: contenido(VALIDO) });
      f.detectChanges();
      (prueba(f, 'publicar-caso') as HTMLButtonElement).click();
      http!
        .expectOne(`${B}/v1/casos/${C}/publicar`)
        .flush({ code: 'STALE_CASE' }, { status: 412, statusText: 'Precondition Failed' });
      // Relectura con la versión nueva; no hay un segundo POST automático.
      responderLecturas({ contenido: contenido(SIN_CORRECTAS), etag: ETAG2 });
      http!.expectNone(`${B}/v1/casos/${C}/publicar`);
      f.detectChanges();
      expect(prueba(f, 'aviso-publicacion')!.textContent).toContain(
        'El caso cambió desde la última lectura',
      );
      expect(prueba(f, 'pendientes')!.textContent).toContain('Primera pregunta');
    });

    it('caso ya publicado con guion pendiente: permite publicar el guion', async () => {
      const f = await montar(PanelPublicacionCaso);
      responderLecturas({
        caso: caso('PUBLICADO'),
        contenido: contenido(VALIDO, 'PUBLICADO'),
        narrativa: { idCaso: C, borrador: guion('Borrador'), publicado: null },
      });
      f.detectChanges();
      expect(prueba(f, 'publicar-caso')).toBeNull();
      (prueba(f, 'publicar-guion') as HTMLButtonElement).click();
      http!.expectOne(`${B}/v1/casos/${C}/narrativa/publicar`).flush(guion('Publicado'));
      responderLecturas({
        caso: caso('PUBLICADO'),
        contenido: contenido(VALIDO, 'PUBLICADO'),
        narrativa: { idCaso: C, borrador: null, publicado: guion('Publicado') },
      });
      f.detectChanges();
      expect(prueba(f, 'aviso-publicacion')!.textContent).toContain('Guion 3D publicado');
    });
  });

  describe('DC-CIERRE-DOCENTE-03 ConstructorCasoEtapas', () => {
    it('sin caso elegido solo ofrece «Información general»', async () => {
      const f = await montar(ConstructorCasoEtapas, '/');
      responderLecturas({});
      f.detectChanges();
      const etapas = [
        ...el(f).querySelectorAll('[data-prueba^="etapa-"].etapa'),
      ] as HTMLButtonElement[];
      expect(etapas.length).toBe(8);
      expect(etapas.map((b) => b.textContent?.trim().split('\n')[0])).toBeDefined();
      expect(etapas[0].disabled).toBeFalse();
      expect(etapas.slice(1).every((b) => b.disabled)).toBeTrue();
      expect(texto(f)).toContain('Crea un caso o elige uno de tus casos');
    });

    it('con caso: muestra el progreso, los requisitos pendientes y navega a Publicación', async () => {
      const f = await montar(ConstructorCasoEtapas);
      responderLecturas({});
      f.detectChanges();
      await f.whenStable();
      responderLecturas({});
      f.detectChanges();
      expect(prueba(f, 'pendientes-publicacion')!.textContent).toContain('2 requisitos pendientes');
      const preguntas = prueba(f, 'etapa-preguntas')!;
      expect(preguntas.getAttribute('data-estado')).toBe('pendiente');
      expect(preguntas.textContent).toContain('0 de 2 listas');
      expect(prueba(f, 'etapa-rubrica')!.getAttribute('data-estado')).toBe('completa');
      // El diseño 3D no es requisito de M3: se muestra como opcional.
      expect(prueba(f, 'etapa-escenarios')!.getAttribute('data-estado')).toBe('opcional');

      (prueba(f, 'etapa-publicacion') as HTMLButtonElement).click();
      f.detectChanges();
      responderLecturas({});
      f.detectChanges();
      expect(prueba(f, 'panel-publicacion')).not.toBeNull();
      expect(prueba(f, 'pendientes')!.textContent).toContain('Primera pregunta');
      expect(texto(f)).not.toContain(C);
    });

    it('DC-CIERRE-AJUSTE-02: el progreso superior sigue a las preguntas guardadas sin cambiar de etapa', async () => {
      const f = await montar(ConstructorCasoEtapas);
      responderLecturas({});
      f.detectChanges();
      await f.whenStable();
      responderLecturas({});
      f.detectChanges();
      (prueba(f, 'etapa-preguntas') as HTMLButtonElement).click();
      f.detectChanges();
      responderLecturas({});
      f.detectChanges();
      expect(prueba(f, 'etapa-preguntas')!.textContent).toContain('0 de 2 listas');
      // El panel relee el contenido tras guardar (aquí, ya con una correcta por pregunta).
      const panel = f.debugElement.query(By.directive(PanelContenidoM3)).componentInstance as PanelContenidoM3;
      panel.contenidoLeido.emit(contenido(VALIDO) as unknown as CasoContenido);
      f.detectChanges();
      expect(prueba(f, 'etapa-preguntas')!.textContent).toContain('1 de 1 listas');
      expect(prueba(f, 'etapa-preguntas')!.getAttribute('data-estado')).toBe('completa');
      expect(http!.match((r) => r.method !== 'GET').length).toBe(0);
    });
  });
});
