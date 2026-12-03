import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentProviders, Provider, signal, Type, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideApiConfig } from '../../core/config/api.config';
import { EstadoSesionPersonal } from '../autenticacion/m1-personal.models';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { provideCapacidadesDc99 } from './capacidades-dc99';
import { CasosSesionStore } from './casos-sesion.store';
import { PanelAdministracionM1 } from './panel-administracion-m1';
import { PanelCasosM3 } from './panel-casos-m3';
import { PanelConvocatoriasM4 } from './panel-convocatorias-m4';
import { PanelRubricaM3 } from './panel-rubrica-m3';
import { PanelSesionesM4 } from './panel-sesiones-m4';

const B = '/api-prueba';
const YO = '11111111-1111-4111-8111-111111111111';
const OTRO = '55555555-5555-4555-8555-555555555555';
const C = '22222222-2222-4222-8222-222222222222';
const S = '33333333-3333-4333-8333-333333333333';
const P = '44444444-4444-4444-8444-444444444444';
const ETAG = '"m3-v2:abc"';

let estado: WritableSignal<EstadoSesionPersonal>;
let http: HttpTestingController;

function valida(): EstadoSesionPersonal {
  return {
    tipo: 'valida',
    identidad: {
      userId: YO,
      correo: 'qa@example.invalid',
      nombre: 'Persona QA',
      rol: 'ROL_DE_PRUEBA',
      permisos: [],
      authPrototype: 'TD-M1-AUTH-PROVISIONAL',
    },
  } as EstadoSesionPersonal;
}

function montar<T>(tipo: Type<T>, extra: (Provider | EnvironmentProviders)[] = []): ComponentFixture<T> {
  estado = signal(valida());
  TestBed.configureTestingModule({
    imports: [tipo],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideApiConfig(B),
      { provide: SesionPersonalM1, useValue: { estado } },
      ...extra,
    ],
  });
  http = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(tipo);
  f.detectChanges();
  return f;
}

const texto = (f: ComponentFixture<unknown>) => (f.nativeElement as HTMLElement).textContent ?? '';
const boton = (f: ComponentFixture<unknown>, etiqueta: string) =>
  [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
    b.textContent?.includes(etiqueta),
  ) as HTMLButtonElement | undefined;
function escribir(f: ComponentFixture<unknown>, selector: string, valor: string): void {
  const el = (f.nativeElement as HTMLElement).querySelector(selector) as HTMLInputElement;
  el.value = valor;
  el.dispatchEvent(new Event('input'));
}
function enviar(f: ComponentFixture<unknown>, indice = 0): void {
  const form = (f.nativeElement as HTMLElement).querySelectorAll('form')[indice];
  form.dispatchEvent(new Event('submit'));
  f.detectChanges();
}

// Algunos casos no crean TestBed: se reinicia para no verificar un controlador anterior.
beforeEach(() => (http = undefined as unknown as HttpTestingController));
afterEach(() => http?.verify());

describe('FE-53-A PanelAdministracionM1', () => {
  beforeEach(() => {});
  function seleccionar(f: ComponentFixture<PanelAdministracionM1>, id = OTRO) {
    (f.componentInstance as any).seleccionarUsuario({
      idUsuario: id,
      rol: 'DOCENTE',
      nombre: 'Docente QA',
      correo: 'docente@example.invalid',
      estado: 'Activo',
      credencialPersonalConfigurada: false,
      estadoInvitacion: 'NO_EMITIDA',
    });
    http.expectOne(`${B}/v1/admin/usuarios/${id}/permisos`).flush({ items: [] });
    f.detectChanges();
  }
  function catalogo(f: ComponentFixture<PanelAdministracionM1>, propio = false) {
    seleccionar(f, propio ? YO : OTRO);
    boton(f, 'Cargar catálogo')!.click();
    http.expectOne(`${B}/v1/admin/roles`).flush({ items: [] });
    http.expectOne(`${B}/v1/admin/permisos`).flush({
      items: [
        { idPermiso: 7, codigo: 'CREAR_CASO', nombre: 'Crear caso' },
        { idPermiso: 3, codigo: 'PUBLICAR_CASO', nombre: 'Publicar caso' },
      ],
    });
    f.detectChanges();
  }
  it('sin sesión válida no consulta ni muestra acciones', () => {
    const f = montar(PanelAdministracionM1);
    estado.set({ tipo: 'no-autenticada' } as EstadoSesionPersonal);
    f.detectChanges();
    expect(texto(f)).toContain('cuenta administradora');
    expect(f.nativeElement.querySelector('button')).toBeNull();
    http.expectNone(() => true);
  });
  it('consulta el catálogo real y presenta nombres comprensibles', () => {
    const f = montar(PanelAdministracionM1);
    catalogo(f);
    expect(texto(f)).toContain('Crear caso');
    expect(texto(f)).toContain('Publicar caso');
    expect(texto(f)).not.toContain(OTRO);
  });
  it('refleja la separación de funciones sin autoasignación de publicación', () => {
    const f = montar(PanelAdministracionM1);
    catalogo(f, true);
    const filas = [...f.nativeElement.querySelectorAll('tbody tr')] as HTMLTableRowElement[];
    expect(
      filas.find((x) => x.textContent?.includes('Publicar caso'))!.querySelector('button')!
        .disabled,
    ).toBeTrue();
    expect(
      filas.find((x) => x.textContent?.includes('Crear caso'))!.querySelector('button')!.disabled,
    ).toBeFalse();
  });
  it('asigna a otro usuario y vuelve a leer los permisos efectivos', () => {
    const f = montar(PanelAdministracionM1);
    catalogo(f);
    boton(f, 'Asignar')!.click();
    http
      .expectOne({ method: 'PUT', url: `${B}/v1/admin/usuarios/${OTRO}/permisos/7` })
      .flush({ idUsuario: OTRO, idPermiso: 7, habilitado: true });
    http
      .expectOne(`${B}/v1/admin/usuarios/${OTRO}/permisos`)
      .flush({ items: [{ idPermiso: 7, codigo: 'CREAR_CASO', nombre: 'Crear caso' }] });
    f.detectChanges();
    expect(texto(f)).toContain('asignado');
    expect(boton(f, 'Revocar')).toBeDefined();
  });
  it('muestra el rechazo del Backend y no un éxito', () => {
    const f = montar(PanelAdministracionM1);
    seleccionar(f);
    boton(f, 'Cargar catálogo')!.click();
    http
      .expectOne(`${B}/v1/admin/roles`)
      .flush({ code: 'ADMIN_REQUIRED' }, { status: 403, statusText: 'Forbidden' });
    expect(http.expectOne(`${B}/v1/admin/permisos`).cancelled).toBeTrue();
    f.detectChanges();
    expect(texto(f)).toContain('No tienes acceso');
    expect(texto(f)).not.toContain('asignado');
  });
  it('alta de docente identifica por nombre y correo, sin mostrar UUID', () => {
    const f = montar(PanelAdministracionM1);
    escribir(f, 'input[formControlName="nombre"]', 'Docente QA');
    escribir(f, 'input[formControlName="correo"]', 'docente@example.invalid');
    enviar(f, 1);
    http
      .expectOne({ method: 'POST', url: `${B}/v1/admin/docentes` })
      .flush(
        {
          idUsuario: OTRO,
          nombre: 'Docente QA',
          correo: 'docente@example.invalid',
          estado: 'Activo',
        },
        { status: 201, statusText: 'Created' },
      );
    f.detectChanges();
    expect(texto(f)).toContain('Docente QA');
    expect(texto(f)).toContain('docente@example.invalid');
    expect(texto(f)).not.toContain(OTRO);
  });
});

describe('FE-53-B PanelCasosM3', () => {
  const caso = { idCaso: C, titulo: 'Caso QA', tiempoEstimadoSegundos: 1800, estado: 'BORRADOR' };

  it('no envía un formulario inválido', () => {
    const f = montar(PanelCasosM3);
    escribir(f, 'input[formControlName="titulo"]', '');
    enviar(f, 0);
    http.expectNone(() => true);
    expect(texto(f)).toContain('El título');
  });

  it('crea, vuelve a consultar el caso persistido y lo presenta', () => {
    const f = montar(PanelCasosM3);
    escribir(f, 'input[formControlName="titulo"]', 'Caso QA');
    enviar(f, 0);
    const post = http.expectOne({ method: 'POST', url: `${B}/v1/casos` });
    expect(post.request.body.titulo).toBe('Caso QA');
    expect(post.request.body.tiempoEstimadoSegundos).toBe(1800);
    post.flush(
      { idCaso: post.request.body.idCaso, estado: 'BORRADOR' },
      { status: 201, statusText: 'Created' },
    );
    http
      .expectOne(`${B}/v1/casos/${post.request.body.idCaso}`)
      .flush({ ...caso, idCaso: post.request.body.idCaso }, { headers: { ETag: ETAG } });
    f.detectChanges();
    expect(texto(f)).toContain('verificado en el servidor');
    expect(texto(f)).toContain('BORRADOR');
  });

  it('un 412 bloquea la edición hasta volver a consultar', () => {
    const f = montar(PanelCasosM3);
    escribir(f, 'input[formControlName="idCaso"]', C);
    enviar(f, 1);
    http.expectOne(`${B}/v1/casos/${C}`).flush(caso, { headers: { ETag: ETAG } });
    f.detectChanges();
    const editar = (f.nativeElement as HTMLElement).querySelectorAll('form')[2];
    const titulo = editar.querySelector('input[formControlName="titulo"]') as HTMLInputElement;
    titulo.value = 'Editado';
    titulo.dispatchEvent(new Event('input'));
    enviar(f, 2);
    const patch = http.expectOne({ method: 'PATCH', url: `${B}/v1/casos/${C}` });
    expect(patch.request.headers.get('If-Match')).toBe(ETAG);
    patch.flush({ code: 'STALE_CASE' }, { status: 412, statusText: 'Precondition Failed' });
    f.detectChanges();
    expect(texto(f)).toContain('HTTP 412');
    expect(boton(f, 'Guardar cambios')!.disabled).toBeTrue();
    expect(boton(f, 'Volver a consultar el caso')).toBeDefined();
  });

  it('muestra el rechazo de publicación del Backend', () => {
    const f = montar(PanelCasosM3);
    escribir(f, 'input[formControlName="idCaso"]', C);
    enviar(f, 1);
    http.expectOne(`${B}/v1/casos/${C}`).flush(caso, { headers: { ETag: ETAG } });
    f.detectChanges();
    boton(f, 'Solicitar publicación')!.click();
    http
      .expectOne({ method: 'POST', url: `${B}/v1/casos/${C}/publicar` })
      .flush({ code: 'CASE_INCOMPLETE' }, { status: 409, statusText: 'Conflict' });
    f.detectChanges();
    expect(texto(f)).toContain('todavía no tiene preguntas');
    expect(texto(f)).not.toContain('Publicación aceptada');
  });

  it('DC-CIERRE-DOCENTE-03: INCONSISTENT_OPTIONS explica qué corregir, sin el genérico «Actualiza la vista»', () => {
    const f = montar(PanelCasosM3);
    escribir(f, 'input[formControlName="idCaso"]', C);
    enviar(f, 1);
    http.expectOne(`${B}/v1/casos/${C}`).flush(caso, { headers: { ETag: ETAG } });
    f.detectChanges();
    boton(f, 'Solicitar publicación')!.click();
    http
      .expectOne({ method: 'POST', url: `${B}/v1/casos/${C}/publicar` })
      .flush({ code: 'INCONSISTENT_OPTIONS' }, { status: 409, statusText: 'Conflict' });
    f.detectChanges();
    const aviso = (f.nativeElement as HTMLElement).querySelector('p.mensaje.error')!;
    expect(aviso.textContent).toContain('exactamente una respuesta correcta');
    expect(aviso.textContent).not.toContain('Actualiza la vista');
    // El código queda solo como detalle técnico secundario.
    expect(aviso.querySelector('.detalle-tecnico')?.textContent).toContain('HTTP 409 · INCONSISTENT_OPTIONS');
  });

  it('acceso no autorizado', () => {
    const f = montar(PanelCasosM3);
    escribir(f, 'input[formControlName="idCaso"]', C);
    enviar(f, 1);
    http
      .expectOne(`${B}/v1/casos/${C}`)
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    f.detectChanges();
    expect(texto(f)).toContain('No tienes acceso');
  });
});

describe('FE-53-C PanelRubricaM3', () => {
  const contenido = {
    idCaso: C,
    titulo: 'Caso QA',
    tiempoEstimadoSegundos: 60,
    estado: 'BORRADOR',
    historia: null,
    desarrolloSituacional: null,
    escenarios: [
      {
        idEscenario: 'e1',
        titulo: 'E',
        orden: 1,
        preguntas: [{ idPregunta: P, enunciado: '¿Qué hace?', orden: 1 }],
      },
    ],
  };

  function cargar(f: ComponentFixture<PanelRubricaM3>, rubrica: 'ninguna' | object): void {
    escribir(f, 'input[formControlName="idCaso"]', C);
    enviar(f, 0);
    http.expectOne(`${B}/v1/casos/${C}/contenido`).flush(contenido, { headers: { ETag: ETAG } });
    const r = http.expectOne(`${B}/v1/casos/${C}/rubrica`);
    if (rubrica === 'ninguna')
      r.flush({ code: 'RUBRIC_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    else r.flush(rubrica, { headers: { ETag: ETAG } });
    f.detectChanges();
  }

  it('sin rúbrica: permite definirla usando la versión del caso', () => {
    const f = montar(PanelRubricaM3);
    cargar(f, 'ninguna');
    expect(texto(f)).toContain('todavía no tiene rúbrica');
    expect(texto(f)).toContain('¿Qué hace?');
    // DC-CIERRE-AJUSTE-03: cobertura de valores por pregunta, necesaria para evaluar.
    expect((f.nativeElement as HTMLElement).querySelector('[data-prueba="rubrica-cobertura"]')?.textContent).toContain('0 de 1');
    expect((f.nativeElement as HTMLElement).querySelector('[data-prueba="falta-valor"]')?.textContent).toContain('necesario para evaluar');
    escribir(f, 'input[formControlName="nombre"]', 'Rúbrica QA');
    boton(f, 'Agregar criterio')!.click();
    f.detectChanges();
    escribir(f, 'input[formControlName="id"]', 'c1');
    escribir(f, 'input[formControlName="descripcion"]', 'Argumenta');
    escribir(f, 'input[formControlName="puntaje"]', '5');
    f.detectChanges();
    const select = (f.nativeElement as HTMLElement).querySelector('select') as HTMLSelectElement;
    select.value = select.options[1].value;
    select.dispatchEvent(new Event('change'));
    escribir(f, 'input[formControlName="valor"]', '5');
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('[data-prueba="rubrica-cobertura"]')?.textContent).toContain('1 de 1');
    expect((f.nativeElement as HTMLElement).querySelector('[data-prueba="falta-valor"]')).toBeNull();
    enviar(f, 1);
    const put = http.expectOne({ method: 'PUT', url: `${B}/v1/casos/${C}/rubrica` });
    expect(put.request.headers.get('If-Match')).toBe(ETAG);
    expect(put.request.body.preguntas).toEqual([
      { idPregunta: P, criterio: 'c1', valorPregunta: 5 },
    ]);
    put.flush(
      {
        idRubrica: 'r1',
        nombre: 'Rúbrica QA',
        descripcion: null,
        puntajeTotal: null,
        completa: true,
        criterios: put.request.body.criterios,
        preguntas: put.request.body.preguntas,
      },
      { headers: { ETag: '"m3-v2:nuevo"' } },
    );
    f.detectChanges();
    expect(texto(f)).toContain('Rúbrica guardada por el servidor (completa)');
  });

  it('un 412 al guardar exige recargar y no sobrescribe', () => {
    const f = montar(PanelRubricaM3);
    cargar(f, {
      idRubrica: 'r1',
      nombre: 'R',
      descripcion: null,
      puntajeTotal: 5,
      completa: false,
      criterios: [{ id: 'c1', descripcion: 'x', puntaje: 5, ponderacion: null }],
      preguntas: [],
    });
    enviar(f, 1);
    const put = http.expectOne({ method: 'PUT', url: `${B}/v1/casos/${C}/rubrica` });
    expect(put.request.headers.get('If-Match')).toBe(ETAG);
    put.flush({ code: 'STALE_CASE' }, { status: 412, statusText: 'Precondition Failed' });
    f.detectChanges();
    expect(texto(f)).toContain('HTTP 412');
    expect(boton(f, 'Guardar rúbrica')!.disabled).toBeTrue();
    expect(boton(f, 'Volver a cargar la rúbrica')).toBeDefined();
  });

  it('DC-CIERRE-AJUSTE-01: aplica las reglas reales de M3 campo por campo y no envía la rúbrica inválida', () => {
    const f = montar(PanelRubricaM3);
    cargar(f, 'ninguna');
    escribir(f, 'input[formControlName="nombre"]', 'Rúbrica QA');
    escribir(f, 'input[formControlName="puntajeTotal"]', '0');
    boton(f, 'Agregar criterio')!.click();
    boton(f, 'Agregar criterio')!.click();
    f.detectChanges();
    const ids = (f.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('input[formControlName="id"]');
    ids[1].value = 'Criterio 1';
    ids[1].dispatchEvent(new Event('input'));
    const campos = (sel: string) =>
      (f.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(`input[formControlName="${sel}"]`);
    const poner = (sel: string, i: number, v: string) => {
      const el = campos(sel)[i];
      el.value = v;
      el.dispatchEvent(new Event('input'));
    };
    poner('descripcion', 0, 'Analiza'); // solo criterios: la descripción de la rúbrica es un textarea
    poner('descripcion', 1, 'Interpreta');
    poner('puntaje', 0, '2.5');
    poner('puntaje', 1, '3');
    poner('ponderacion', 0, '0.333');
    poner('ponderacion', 1, '0.5');
    escribir(f, 'input[formControlName="valor"]', '4'); // valor sin criterio
    f.detectChanges();
    enviar(f, 1);
    http.expectNone({ method: 'PUT', url: `${B}/v1/casos/${C}/rubrica` });
    const resumen = (f.nativeElement as HTMLElement).querySelector('[data-prueba="rubrica-errores"]')!.textContent!;
    expect(resumen).toContain('Puntaje total: Debe ser mayor que 0.');
    expect(resumen).toContain('Criterio 1 («Criterio 1») · puntaje: Debe ser un número entero');
    expect(resumen).toContain('Criterio 1 («Criterio 1») · ponderación: Admite como máximo 2 decimales');
    expect(resumen).toContain('Criterio 2 («Criterio 1») · nombre corto: ya lo usa otro criterio.');
    expect(resumen).toContain('Pregunta «¿Qué hace?»: Elige un criterio o deja vacío el valor.');
    expect(texto(f)).toContain('Suma de puntajes de los criterios: 5.5');
    expect(texto(f)).toContain('Suma de ponderaciones: 0.83');
  });

  it('DC-CIERRE-AJUSTE-01: un 400 INVALID_CASE_REQUEST enumera las reglas en lugar de un mensaje genérico', () => {
    const f = montar(PanelRubricaM3);
    cargar(f, {
      idRubrica: 'r1',
      nombre: 'R',
      descripcion: null,
      puntajeTotal: 5,
      completa: true,
      criterios: [{ id: 'c1', descripcion: 'x', puntaje: 5, ponderacion: 0.8 }],
      preguntas: [],
    });
    expect(texto(f)).toContain('Suma de ponderaciones: 0.8');
    enviar(f, 1);
    http
      .expectOne({ method: 'PUT', url: `${B}/v1/casos/${C}/rubrica` })
      .flush({ code: 'INVALID_CASE_REQUEST' }, { status: 400, statusText: 'Bad Request' });
    f.detectChanges();
    expect(texto(f)).toContain('puntaje de cada criterio entero y mayor que 0');
  });

  it('un 428 también bloquea el guardado', () => {
    const f = montar(PanelRubricaM3);
    cargar(f, {
      idRubrica: 'r1',
      nombre: 'R',
      descripcion: null,
      puntajeTotal: null,
      completa: false,
      criterios: [],
      preguntas: [],
    });
    enviar(f, 1);
    http
      .expectOne(`${B}/v1/casos/${C}/rubrica`)
      .flush({ code: 'IF_MATCH_REQUIRED' }, { status: 428, statusText: 'Precondition Required' });
    f.detectChanges();
    expect(texto(f)).toContain('HTTP 428');
    expect(boton(f, 'Guardar rúbrica')!.disabled).toBeTrue();
  });
});

describe('FE-53-D PanelSesionesM4', () => {
  const sesion = {
    id: S,
    casoId: C,
    docenteId: YO,
    titulo: 'Sesión QA',
    mensajePersonalizado: null,
    fechaInicio: '2026-12-01T13:00:00Z',
    fechaFin: '2026-12-01T15:00:00Z',
    estado: 'SinIniciar',
    creadoEn: null,
    fechaInicioReal: null,
    fechaFinReal: null,
    tiempoMaximoParticipacionSegundos: 1800,
    lugarFisico: null,
  };
  const S2 = '99999999-9999-4999-8999-999999999999';
  const E1 = '12121212-1212-4212-8212-121212121212';
  const URL_CONV = `${B}/m4/sesiones/${S}/convocatorias`;
  const convocatoria = (id: string, nombre: string, correo: string) => ({
    id,
    sesionId: S,
    estudianteId: E1,
    convocadoEn: '2026-12-01T12:00:00Z',
    estadoAutorizacion: 'Autorizado',
    fechaRetiro: null,
    estudianteNombre: nombre,
    estudianteCorreo: correo,
  });
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const prueba = (f: ComponentFixture<unknown>, id: string) =>
    el(f).querySelector(`[data-prueba="${id}"]`) as HTMLElement | null;

  /** Responde todas las consultas de convocados pendientes de una sesión (detalle y recuento). */
  function convocados(f: ComponentFixture<unknown>, lista: unknown[] = [], id = S): void {
    http.match(`${B}/m4/sesiones/${id}/convocatorias`).forEach((r) => r.flush(lista));
    f.detectChanges();
  }

  function listar(f: ComponentFixture<PanelSesionesM4>, lista: unknown[] = [sesion]): void {
    boton(f, 'Actualizar')!.click();
    http.expectOne(`${B}/m4/sesiones`).flush(lista);
    f.detectChanges();
  }

  function detalle(f: ComponentFixture<PanelSesionesM4>, s = sesion, lista: unknown[] = []): void {
    listar(f, [s]);
    convocados(f, lista);
    boton(f, 'Ver detalle')!.click();
    http.expectOne(`${B}/m4/sesiones/${S}`).flush(s);
    convocados(f, lista);
  }

  /** DC-CIERRE-DOCENTE-01: el caso se elige por su título entre los casos publicados propios. */
  function elegirCasoPublicado(f: ComponentFixture<PanelSesionesM4>): void {
    TestBed.inject(CasosSesionStore).recordar({
      idCaso: C,
      titulo: 'Caso QA publicado',
      tiempoEstimadoSegundos: 600,
      estado: 'PUBLICADO',
    });
    prueba(f, 'vista-programar')!.click();
    f.detectChanges();
    expect(texto(f)).not.toContain(C);
    boton(f, 'Caso QA publicado')!.click();
    f.detectChanges();
    expect(prueba(f, 'caso-elegido')?.textContent).toContain('Caso QA publicado');
  }

  it('valida el rango de fechas antes de enviar', () => {
    const f = montar(PanelSesionesM4, [provideRouter([])]);
    elegirCasoPublicado(f);
    escribir(f, 'input[formControlName="titulo"]', 'Sesión QA');
    escribir(f, 'input[formControlName="fechaInicio"]', '2026-12-01T10:00');
    escribir(f, 'input[formControlName="fechaFin"]', '2026-12-01T09:00');
    enviar(f, 0);
    http.expectNone(() => true);
    expect(texto(f)).toContain('posterior al inicio');
  });

  it('programa la sesión, recarga el listado real y abre su detalle sin convocados', () => {
    const f = montar(PanelSesionesM4, [provideRouter([])]);
    elegirCasoPublicado(f);
    escribir(f, 'input[formControlName="titulo"]', 'Sesión QA');
    escribir(f, 'input[formControlName="fechaInicio"]', '2026-12-01T08:00');
    escribir(f, 'input[formControlName="fechaFin"]', '2026-12-01T10:00');
    enviar(f, 0);
    // El caso elegido se vuelve a consultar en M3 para confirmar que sigue publicado.
    http.expectOne({ method: 'GET', url: `${B}/v1/casos/${C}` }).flush(
      { idCaso: C, titulo: 'Caso QA publicado', tiempoEstimadoSegundos: 600, estado: 'PUBLICADO' },
      { headers: { ETag: ETAG } },
    );
    const post = http.expectOne({ method: 'POST', url: `${B}/m4/sesiones` });
    expect(post.request.body.fechaInicio).toMatch(/Z$/);
    expect(post.request.body.casoId).toBe(C);
    post.flush(sesion, { status: 201, statusText: 'Created' });
    http.expectOne(`${B}/m4/sesiones`).flush([sesion]);
    convocados(f);
    expect(texto(f)).toContain('Sesión programada');
    expect(prueba(f, 'convocados-detalle')).not.toBeNull();
    expect(prueba(f, 'sin-convocados')?.textContent).toContain('Convócalos antes de iniciarla');
    expect(prueba(f, 'ir-convocatorias')?.textContent).toContain('Convocar estudiantes');
  });

  it('DC-CIERRE-FUNCIONAL-04: «Mis sesiones» busca, filtra y cuenta convocados del servidor', () => {
    const f = montar(PanelSesionesM4, [provideRouter([])]);
    listar(f, [sesion, { ...sesion, id: S2, titulo: 'Taller avanzado', estado: 'EnCurso' }]);
    convocados(f, [convocatoria('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Ana', 'ana@example.invalid')]);
    convocados(f, [], S2);
    const cuentas = [...el(f).querySelectorAll('[data-prueba="convocados-sesion"]')].map((c) => c.textContent?.trim());
    expect(cuentas).toEqual(['1', '0']);
    expect(texto(f)).toContain('30 min');
    const buscar = prueba(f, 'buscar-sesion') as HTMLInputElement;
    buscar.value = 'taller';
    buscar.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(el(f).querySelectorAll('[data-prueba="fila-sesion"]').length).toBe(1);
    buscar.value = '';
    buscar.dispatchEvent(new Event('input'));
    const filtro = prueba(f, 'filtro-estado') as HTMLSelectElement;
    filtro.value = 'SinIniciar';
    filtro.dispatchEvent(new Event('change'));
    f.detectChanges();
    expect(el(f).querySelectorAll('[data-prueba="fila-sesion"]').length).toBe(1);
    expect(texto(f)).toContain('Sesión QA');
  });

  it('DC-CIERRE-FUNCIONAL-04: iniciar sin convocados advierte y solo actúa tras confirmar', () => {
    const f = montar(PanelSesionesM4, [provideRouter([])]);
    detalle(f);
    expect(boton(f, 'Pasar a «En curso»')).toBeDefined();
    expect(boton(f, 'Pasar a «Finalizado»')).toBeUndefined();
    const confirmar = spyOn(window, 'confirm').and.returnValue(false);
    boton(f, 'Pasar a «En curso»')!.click();
    expect(confirmar.calls.mostRecent().args[0]).toContain('no tiene estudiantes convocados');
    http.expectNone({ method: 'PATCH' });
    confirmar.and.returnValue(true);
    boton(f, 'Pasar a «En curso»')!.click();
    const patch = http.expectOne({ method: 'PATCH', url: `${B}/m4/sesiones/${S}/estado` });
    expect(patch.request.body).toEqual({ nuevoEstado: 'EnCurso' });
    patch.flush({ code: 'M4-REGLA' }, { status: 409, statusText: 'Conflict' });
    f.detectChanges();
    const aviso = el(f).querySelector('p.mensaje.error')!;
    expect(aviso.textContent).toContain('regla académica');
    expect(aviso.querySelector('.detalle-tecnico')?.textContent).toContain('HTTP 409');
  });

  it('DC-CIERRE-FUNCIONAL-04: el detalle muestra a los convocados con nombre y correo tras recargar', () => {
    const f = montar(PanelSesionesM4, [provideRouter([])]);
    detalle(f, sesion, [convocatoria('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Ana Pérez', 'ana@example.invalid')]);
    const fila = prueba(f, 'convocado')!;
    expect(fila.textContent).toContain('Ana Pérez');
    expect(fila.textContent).toContain('ana@example.invalid');
    expect(fila.textContent).toContain('Autorizado');
    expect(texto(f)).not.toContain(E1);
    const confirmar = spyOn(window, 'confirm').and.returnValue(false);
    boton(f, 'Pasar a «En curso»')!.click();
    expect(confirmar.calls.mostRecent().args[0]).toContain('1 estudiante convocado');
  });

  it('una sesión iniciada no ofrece edición y mantiene el historial de convocados', () => {
    const f = montar(PanelSesionesM4, [provideRouter([])]);
    detalle(f, { ...sesion, estado: 'EnCurso' } as typeof sesion);
    expect(boton(f, 'Guardar programación')).toBeUndefined();
    expect(texto(f)).toContain('ya no admite cambios');
    expect(prueba(f, 'ir-convocatorias')?.textContent).toContain('Ver historial de convocatorias');
    expect(prueba(f, 'sin-convocados')?.textContent).toContain('programa una nueva sesión');
    const confirmar = spyOn(window, 'confirm').and.returnValue(false);
    boton(f, 'Pasar a «Finalizado»')!.click();
    // Sin DD-09 en este entorno de prueba no se afirma que no haya intentos.
    expect(confirmar.calls.mostRecent().args[0]).toContain('No se pudo verificar si hay intentos en curso');
    expect(confirmar.calls.mostRecent().args[0]).toContain('no cierra los intentos vigentes');
  });

  it('DC-CIERRE-FUNCIONAL-04: con DD-09 une participación, intentos y evaluación y advierte intentos en curso', () => {
    const f = montar(PanelSesionesM4, [provideRouter([]), provideCapacidadesDc99({ consultaParticipaciones: true })]);
    const enCurso = { ...sesion, estado: 'EnCurso' } as typeof sesion;
    listar(f, [enCurso]);
    convocados(f);
    // DC-CIERRE-AJUSTE-03: acceso directo a «Evaluaciones y resultados» desde la lista (mismo módulo del detalle).
    const ir = prueba(f, 'ver-evaluaciones') as HTMLButtonElement;
    expect(ir.textContent).toContain('Evaluaciones y resultados');
    ir.click();
    http.expectOne(`${B}/m4/sesiones/${S}`).flush(enCurso);
    const ID_CONV = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    http.match(URL_CONV).forEach((r) => r.flush([convocatoria(ID_CONV, 'Ana Pérez', 'ana@example.invalid')]));
    http.expectOne(`${B}/v1/docente/sesiones/${S}/participaciones`).flush({
      items: [
        {
          idConvocatoria: ID_CONV,
          idEstudiante: E1,
          nombreEstudiante: 'Ana Pérez',
          caso: 'Caso',
          sesion: 'Sesión QA',
          fechaSesion: null,
          estadoConvocatoria: 'Autorizado',
          fechaRetiro: null,
          idParticipacion: null,
          fechaIngreso: null,
          numeroIntentos: 1,
          estadoParticipacion: 'PARTICIPACION_INICIADA',
          idIntentoConsiderado: null,
          inicioIntento: null,
          finIntento: null,
          estadoEvaluacion: 'SIN_EVALUAR',
          calificacionPublicada: null,
          fechaPublicacion: null,
        },
      ],
    });
    f.detectChanges();
    const fila = prueba(f, 'convocado')!;
    expect(fila.textContent).toContain('Participación iniciada');
    expect(fila.textContent).toContain('Sin evaluar');
    expect(prueba(f, 'resumen-convocados')?.textContent).toContain('Intentos en curso');
    expect(prueba(f, 'evaluacion-m6')?.textContent).toContain('Evaluaciones y resultados');
    const confirmar = spyOn(window, 'confirm').and.returnValue(false);
    boton(f, 'Pasar a «Finalizado»')!.click();
    expect(confirmar.calls.mostRecent().args[0]).toContain('Hay 1 estudiante con un intento en curso');
    http.expectNone({ method: 'PATCH' });
  });
});

describe('FE-53-E PanelConvocatoriasM4', () => {
  // DC-CIERRE-EVALUACION-FINAL-01: el panel enlaza al detalle de la sesión (RouterLink).
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));
  const sesion = {
    id: S,
    casoId: C,
    docenteId: YO,
    titulo: 'Sesión QA',
    mensajePersonalizado: null,
    fechaInicio: '2026-12-01T13:00:00Z',
    fechaFin: '2026-12-01T15:00:00Z',
    estado: 'SinIniciar',
    creadoEn: null,
    fechaInicioReal: null,
    fechaFinReal: null,
    tiempoMaximoParticipacionSegundos: 1800,
    lugarFisico: null,
  };

  function abrir(f: ComponentFixture<PanelConvocatoriasM4>, s = sesion): void {
    boton(f, 'Consultar sesiones')!.click();
    http.expectOne(`${B}/m4/sesiones`).flush([s]);
    f.detectChanges();
    boton(f, 'Sesión QA')!.click();
    http.expectOne(`${B}/m4/sesiones/${S}/convocatorias`).flush([]);
    f.detectChanges();
  }

  const LUCIA = {
    idEstudiante: P,
    nombre: 'Lucía QA',
    correo: 'lucia@example.invalid',
    estado: 'Activo',
  };
  const Q2 = '77777777-7777-4777-8777-777777777777';
  const MARIO = {
    idEstudiante: Q2,
    nombre: 'Mario QA',
    correo: 'mario@example.invalid',
    estado: 'Activo',
  };
  const conAlta = () => [provideCapacidadesDc99({ altaEstudiantes: true })];
  const convocatoria = (id: string, e: { idEstudiante: string; nombre: string; correo: string }) => ({
    id,
    sesionId: S,
    estudianteId: e.idEstudiante,
    convocadoEn: '2026-11-21T10:00:00Z',
    estadoAutorizacion: null,
    fechaRetiro: null,
    estudianteNombre: e.nombre,
    estudianteCorreo: e.correo,
  });

  /** Busca por nombre o correo con el selector y marca a los estudiantes indicados. */
  function buscarYElegir(
    f: ComponentFixture<PanelConvocatoriasM4>,
    q: string,
    lista: object[],
    marcar: string[],
  ): void {
    escribir(f, '[data-prueba="buscar-estudiante"]', q);
    enviar(f, 0);
    const get = http.expectOne(
      (r) => r.method === 'GET' && r.url.startsWith(`${B}/v1/personal/estudiantes`),
    );
    expect(get.request.url).toBe(`${B}/v1/personal/estudiantes?q=${encodeURIComponent(q)}`);
    get.flush({ items: lista });
    f.detectChanges();
    for (const nombre of marcar) {
      const caja = (f.nativeElement as HTMLElement).querySelector(
        `input[aria-label="Elegir a ${nombre}"]`,
      ) as HTMLInputElement;
      caja.checked = true;
      caja.dispatchEvent(new Event('change'));
      f.detectChanges();
    }
  }

  it('convoca a varios estudiantes elegidos por nombre y vuelve a consultar el listado persistido', () => {
    const f = montar(PanelConvocatoriasM4, conAlta());
    abrir(f);
    expect(texto(f)).toContain('no tiene estudiantes convocados');
    expect((f.nativeElement as HTMLElement).querySelector('input[formControlName="estudianteId"]')).toBeNull();
    expect(boton(f, 'Convocar seleccionados (0)')!.disabled).toBeTrue();
    buscarYElegir(f, 'QA', [LUCIA, MARIO], ['Lucía QA', 'Mario QA']);
    boton(f, 'Convocar seleccionados (2)')!.click();
    f.detectChanges();
    // DC-CIERRE-FUNCIONAL-04: primero se revisa la selección; nada se envía hasta confirmar.
    http.expectNone({ method: 'POST' });
    const revision = (f.nativeElement as HTMLElement).querySelector('[data-prueba="revision-convocatoria"]')!;
    expect(revision.textContent).toContain('Lucía QA · lucia@example.invalid');
    expect(revision.textContent).toContain('Mario QA · mario@example.invalid');
    boton(f, 'Confirmar convocatoria')!.click();
    const p1 = http.expectOne({ method: 'POST', url: `${B}/m4/sesiones/${S}/convocatorias` });
    expect(p1.request.body).toEqual({ estudianteId: P });
    p1.flush(convocatoria(OTRO, LUCIA), { status: 201, statusText: 'Created' });
    const p2 = http.expectOne({ method: 'POST', url: `${B}/m4/sesiones/${S}/convocatorias` });
    expect(p2.request.body).toEqual({ estudianteId: Q2 });
    p2.flush(convocatoria(YO, MARIO), { status: 201, statusText: 'Created' });
    http
      .expectOne(`${B}/m4/sesiones/${S}/convocatorias`)
      .flush([convocatoria(OTRO, LUCIA), convocatoria(YO, MARIO)]);
    f.detectChanges();
    expect(texto(f)).toContain('Convocados y verificados en el servidor: Lucía QA, Mario QA.');
    const resultado = (f.nativeElement as HTMLElement).querySelectorAll('[data-prueba="resultado-convocatoria"] li[data-resultado="ok"]');
    expect(resultado.length).toBe(2);
    expect(texto(f)).toContain('Convocados vigentes: 2');
    expect(texto(f)).toContain('Lucía QA · lucia@example.invalid');
    expect(texto(f)).toContain('Mario QA · mario@example.invalid');
    // Los ya convocados no se pueden volver a elegir y no se muestra ningún identificador.
    expect(texto(f)).toContain('Ya convocado');
    expect(boton(f, 'Convocar seleccionados (0)')).toBeDefined();
    expect(texto(f)).not.toContain(P);
    expect(texto(f)).not.toContain(Q2);
  });

  it('muestra los convocados con nombre y correo del servidor sin haberlos buscado (recarga)', () => {
    const f = montar(PanelConvocatoriasM4, conAlta());
    boton(f, 'Consultar sesiones')!.click();
    http.expectOne(`${B}/m4/sesiones`).flush([sesion]);
    f.detectChanges();
    boton(f, 'Sesión QA')!.click();
    http
      .expectOne(`${B}/m4/sesiones/${S}/convocatorias`)
      .flush([convocatoria(OTRO, LUCIA), { ...convocatoria(YO, MARIO), estudianteNombre: null, estudianteCorreo: null }]);
    f.detectChanges();
    expect(texto(f)).toContain('Lucía QA · lucia@example.invalid');
    expect(texto(f)).toContain('Estudiante sin datos disponibles');
    expect(texto(f)).not.toContain(P);
    expect(texto(f)).not.toContain(Q2);
  });

  it('muestra un 409 de convocatoria como rechazo nombrando al estudiante', () => {
    const f = montar(PanelConvocatoriasM4, conAlta());
    abrir(f);
    buscarYElegir(f, 'lucia@example.invalid', [LUCIA], ['Lucía QA']);
    boton(f, 'Convocar seleccionados (1)')!.click();
    f.detectChanges();
    boton(f, 'Confirmar convocatoria')!.click();
    http
      .expectOne({ method: 'POST', url: `${B}/m4/sesiones/${S}/convocatorias` })
      .flush({ code: 'M4-DUPLICADA' }, { status: 409, statusText: 'Conflict' });
    http.expectOne(`${B}/m4/sesiones/${S}/convocatorias`).flush([]);
    f.detectChanges();
    expect(texto(f)).toContain('No convocados: Lucía QA: ya estaba convocado');
    expect(
      (f.nativeElement as HTMLElement).querySelector('[data-prueba="resultado-convocatoria"] li[data-resultado="error"]')?.textContent,
    ).toContain('Lucía QA · lucia@example.invalid');
  });

  it('no permite elegir a un estudiante sin acceso habilitado', () => {
    const f = montar(PanelConvocatoriasM4, conAlta());
    abrir(f);
    buscarYElegir(f, 'QA', [{ ...LUCIA, estado: 'Suspendido' }], []);
    const caja = (f.nativeElement as HTMLElement).querySelector(
      'input[aria-label="Elegir a Lucía QA"]',
    ) as HTMLInputElement;
    expect(caja.disabled).toBeTrue();
    expect(texto(f)).toContain('Acceso no disponible');
  });

  it('no ofrece convocar en una sesión iniciada', () => {
    const f = montar(PanelConvocatoriasM4);
    abrir(f, { ...sesion, estado: 'EnCurso' });
    expect(boton(f, 'Convocar seleccionados')).toBeUndefined();
    expect(texto(f)).toContain('no admite nuevas convocatorias');
    // DC-CIERRE-FUNCIONAL-04: la sesión iniciada aparece como «Solo historial» y explica cómo continuar.
    expect((f.nativeElement as HTMLElement).querySelector('[data-prueba="sesiones-cerradas"]')?.textContent).toContain('Sesión QA');
    expect(texto(f)).toContain('programa una sesión nueva');
    expect(texto(f)).not.toContain('HTTP');
  });
});
