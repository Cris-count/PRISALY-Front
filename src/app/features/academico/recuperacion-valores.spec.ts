import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideApiConfig } from '../../core/config/api.config';
import { provideM1PersonalLocal } from '../autenticacion/m1-personal-http';
import { CredencialPersonalMemoria } from '../autenticacion/m1-personal-memoria';
import { EstadoSesionPersonal } from '../autenticacion/m1-personal.models';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { personalAcademicoInterceptor } from './academico-http';
import { CapacidadesBackendDc99, provideCapacidadesDc99 } from './capacidades-dc99';
import { leerRubrica } from './casos-m3.api';
import { FalloEvaluacion, mensajeEvaluacion } from './evaluacion-m6.api';
import { PanelRecuperacionValores, valorValido } from './panel-recuperacion-valores';
import { FalloRecuperacion, mensajeRecuperacion } from './recuperacion-valores.api';

/**
 * DC-CIERRE-EVALUACION-FINAL-02 · «Completar valores de evaluación». Dobles HTTP con la forma de
 * `CasoRecuperacionValoresController` (M3, V027). Datos ficticios; no es E2E.
 */
const B = '/api-prueba';
const CASO = '11111111-1111-4111-8111-111111111111';
const P2 = '22222222-2222-4222-8222-222222222222';
const P3 = '33333333-3333-4333-8333-333333333333';
const URL = `${B}/v1/casos/${CASO}/recuperacion-valores`;
// Doble de prueba; no es una credencial real.
const TOKEN = 'token-de-prueba-no-real';

const ELEGIBLE = {
  idCaso: CASO,
  titulo: 'Caso QA',
  elegible: true,
  motivoNoElegible: null,
  preguntasSinValor: [
    {
      idPregunta: P2,
      enunciado: '¿Pregunta dos?',
      escenario: 'Urgencias',
      ordenEscenario: 1,
      orden: 2,
    },
    {
      idPregunta: P3,
      enunciado: '¿Pregunta tres?',
      escenario: 'Urgencias',
      ordenEscenario: 1,
      orden: 3,
    },
  ],
  valoresRegistrados: 1,
  totalRegistrado: 6,
  sesiones: 1,
  participaciones: 1,
  intentosFinalizados: 1,
  calificaciones: 0,
  recuperacionPrevia: null,
};

describe('DC-CIERRE-EVALUACION-FINAL-02 · Completar valores de evaluación', () => {
  let http: HttpTestingController;

  const valida = () =>
    ({
      tipo: 'valida',
      identidad: {
        userId: CASO,
        correo: 'docente@example.invalid',
        nombre: 'Docente QA',
        rol: 'DOCENTE',
        permisos: [],
        authPrototype: 'TD-M1-AUTH-PROVISIONAL',
      },
    }) as EstadoSesionPersonal;

  function montar(
    c: Partial<CapacidadesBackendDc99> = { recuperacionValores: true },
  ): ComponentFixture<PanelRecuperacionValores> {
    TestBed.configureTestingModule({
      imports: [PanelRecuperacionValores],
      providers: [
        provideApiConfig(B),
        provideM1PersonalLocal(),
        provideHttpClient(withInterceptors([personalAcademicoInterceptor])),
        provideHttpClientTesting(),
        provideCapacidadesDc99(c),
        { provide: SesionPersonalM1, useValue: { estado: signal(valida()) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(CredencialPersonalMemoria).guardar(TOKEN);
    const f = TestBed.createComponent(PanelRecuperacionValores);
    f.componentRef.setInput('idCaso', CASO);
    f.detectChanges();
    return f;
  }
  afterEach(() => http?.verify());

  const raiz = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const prueba = (f: ComponentFixture<unknown>, id: string) =>
    raiz(f).querySelector(`[data-prueba="${id}"]`) as HTMLElement | null;
  const todos = (f: ComponentFixture<unknown>, id: string) =>
    [...raiz(f).querySelectorAll(`[data-prueba="${id}"]`)] as HTMLInputElement[];
  function escribir(
    f: ComponentFixture<unknown>,
    el: HTMLInputElement | HTMLTextAreaElement,
    v: string,
  ): void {
    el.value = v;
    el.dispatchEvent(new Event('input'));
    f.detectChanges();
  }
  function abrirElegible(): ComponentFixture<PanelRecuperacionValores> {
    const f = montar();
    const req = http.expectOne({ method: 'GET', url: URL });
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    req.flush(ELEGIBLE);
    f.detectChanges();
    prueba(f, 'abrir-recuperacion')!.click();
    f.detectChanges();
    return f;
  }

  it('sin la capacidad no consulta al servidor ni muestra la acción', () => {
    const f = montar({});
    http.expectNone(URL);
    expect(prueba(f, 'recuperacion-valores')).toBeNull();
  });

  it('solo aparece cuando el servidor confirma la elegibilidad', () => {
    const f = montar();
    http
      .expectOne(URL)
      .flush({ ...ELEGIBLE, elegible: false, motivoNoElegible: 'RECOVERY_ALREADY_DONE' });
    f.detectChanges();
    expect(prueba(f, 'recuperacion-valores')).toBeNull();
    expect(prueba(f, 'abrir-recuperacion')).toBeNull();
  });

  it('un 404 (interruptor apagado) o 403 oculta la acción sin mostrar errores', () => {
    const f = montar();
    http.expectOne(URL).flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    f.detectChanges();
    expect(prueba(f, 'recuperacion-valores')).toBeNull();
    expect(prueba(f, 'recuperacion-aviso')).toBeNull();
  });

  it('muestra las preguntas sin valor, sin valores por defecto ni respuestas, y explica la reparación', () => {
    const f = abrirElegible();
    const filas = todos(f, 'pregunta-sin-valor');
    expect(filas.length).toBe(2);
    expect(filas[0].textContent).toContain('¿Pregunta dos?');
    expect(todos(f, 'valor-pregunta').map((i) => i.value)).toEqual(['', '']);
    const explicacion = prueba(f, 'recuperacion-explicacion')!.textContent!;
    expect(explicacion).toContain('excepcional');
    expect(explicacion).toContain('no se pueden modificar');
    expect(raiz(f).textContent).not.toContain('Respuesta');
    expect(prueba(f, 'recuperacion-total')!.textContent).toContain('6');
    expect((prueba(f, 'guardar-recuperacion') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('exige todos los valores válidos, la justificación y la confirmación; envía exactamente lo escrito', () => {
    const f = abrirElegible();
    const [v2, v3] = todos(f, 'valor-pregunta');
    const guardar = prueba(f, 'guardar-recuperacion') as HTMLButtonElement;
    escribir(f, v2, '4');
    escribir(f, v3, '0');
    expect(raiz(f).textContent).toContain('Mayor que 0');
    escribir(f, v3, '2,5');
    expect(prueba(f, 'recuperacion-total')!.textContent).toContain('12.5');
    expect(guardar.disabled).toBeTrue();
    escribir(f, prueba(f, 'recuperacion-motivo') as HTMLTextAreaElement, 'Corto');
    const casilla = prueba(f, 'recuperacion-confirmacion') as HTMLInputElement;
    casilla.click();
    f.detectChanges();
    expect(guardar.disabled).toBeTrue();
    escribir(
      f,
      prueba(f, 'recuperacion-motivo') as HTMLTextAreaElement,
      'Caso publicado antes de exigir valores.',
    );
    expect(guardar.disabled).toBeFalse();
    guardar.click();
    f.detectChanges();
    const req = http.expectOne({ method: 'POST', url: URL });
    expect(req.request.body).toEqual({
      motivo: 'Caso publicado antes de exigir valores.',
      confirmacion: true,
      valores: [
        { idPregunta: P2, valorPregunta: 4 },
        { idPregunta: P3, valorPregunta: 2.5 },
      ],
    });
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    req.flush({
      idRecuperacion: CASO,
      fecha: '2026-12-03T12:00:00Z',
      valores: {},
      totalPuntos: 12.5,
    });
    f.detectChanges();
    expect(prueba(f, 'recuperacion-valores')).toBeNull();
    expect(prueba(f, 'recuperacion-aviso')!.textContent).toContain('Ya puedes evaluar');
  });

  it('un rechazo del servidor se explica sin reproducir el mensaje técnico', () => {
    const f = abrirElegible();
    const [v2, v3] = todos(f, 'valor-pregunta');
    escribir(f, v2, '4');
    escribir(f, v3, '1');
    escribir(
      f,
      prueba(f, 'recuperacion-motivo') as HTMLTextAreaElement,
      'Justificación suficiente.',
    );
    (prueba(f, 'recuperacion-confirmacion') as HTMLInputElement).click();
    f.detectChanges();
    (prueba(f, 'guardar-recuperacion') as HTMLButtonElement).click();
    http
      .expectOne(URL)
      .flush(
        { code: 'RECOVERY_GRADES_EXIST', message: 'x' },
        { status: 409, statusText: 'Conflict' },
      );
    f.detectChanges();
    expect(prueba(f, 'recuperacion-aviso')!.textContent).toContain('calificaciones registradas');
    expect(prueba(f, 'formulario-recuperacion')).not.toBeNull();
  });

  it('valores, mensajes y lectura de la rúbrica con un valor sin criterio', () => {
    expect(valorValido('4')).toBeTrue();
    expect(valorValido('4.25')).toBeTrue();
    expect(valorValido('0')).toBeFalse();
    expect(valorValido('1.234')).toBeFalse();
    expect(valorValido('-2')).toBeFalse();
    expect(valorValido('')).toBeFalse();
    expect(mensajeRecuperacion(new FalloRecuperacion(409, 'RECOVERY_ALREADY_DONE'))).toContain(
      'una vez',
    );
    expect(
      mensajeEvaluacion(new FalloEvaluacion(422, 'EVALUACION_RECHAZADA', 'PESOS_INCOMPLETOS')),
    ).toContain('Completar valores de evaluación');
    const r = leerRubrica({
      idRubrica: CASO,
      nombre: 'Rúbrica',
      descripcion: null,
      puntajeTotal: null,
      completa: true,
      criterios: [{ id: 'C1', descripcion: 'Criterio', puntaje: 1, ponderacion: null }],
      preguntas: [
        { idPregunta: P2, valorPregunta: 4, criterio: null },
        { idPregunta: P3, valorPregunta: 6, criterio: 'C1' },
      ],
    });
    expect(r.preguntas.map((p) => p.criterio)).toEqual(['', 'C1']);
  });
});
