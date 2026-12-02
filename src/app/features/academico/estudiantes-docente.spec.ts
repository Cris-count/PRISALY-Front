import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Provider, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { provideApiConfig } from '../../core/config/api.config';
import { EstadoSesionPersonal } from '../autenticacion/m1-personal.models';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { FalloAcademico } from './academico-http';
import { provideCapacidadesDc99 } from './capacidades-dc99';
import { EstudiantePersonal, EstudiantesPersonalApi } from './estudiantes-personal.api';
import { PanelEstudiantesDocente } from './panel-estudiantes-docente';

/** DC-CIERRE-DOCENTE-01 · Estudiantes del espacio docente (`/v1/personal/estudiantes`). */
const B = '/api-prueba';
const URL = `${B}/v1/personal/estudiantes`;
const E1 = '44444444-4444-4444-8444-444444444444';
const E2 = '77777777-7777-4777-8777-777777777777';
const LUCIA: EstudiantePersonal = {
  idEstudiante: E1,
  nombre: 'Lucía QA',
  correo: 'lucia@example.invalid',
  estado: 'Activo',
};
const MARIO: EstudiantePersonal = {
  idEstudiante: E2,
  nombre: 'Mario QA',
  correo: 'mario@example.invalid',
  estado: 'Activo',
};

let http: HttpTestingController;

function configurar(extra: Provider[] = [], tipo: EstadoSesionPersonal['tipo'] = 'valida'): void {
  const estado = signal({
    tipo,
    identidad: {
      userId: '11111111-1111-4111-8111-111111111111',
      correo: 'docente@example.invalid',
      nombre: 'Docente QA',
      rol: 'DOCENTE',
      permisos: ['GESTIONAR_SESION'],
      authPrototype: 'TD-M1-AUTH-PROVISIONAL',
    },
  } as EstadoSesionPersonal);
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideApiConfig(B),
      { provide: SesionPersonalM1, useValue: { estado } },
      ...extra,
    ],
  });
  http = TestBed.inject(HttpTestingController);
}

afterEach(() => http?.verify());

describe('DC-CIERRE-DOCENTE-01 EstudiantesPersonalApi', () => {
  beforeEach(() => configurar());

  it('busca por nombre o correo con el texto codificado y sin parámetro si está vacío', async () => {
    const api = TestBed.inject(EstudiantesPersonalApi);
    const p1 = firstValueFrom(api.buscar('  Lucía & co  '));
    const r1 = http.expectOne(`${URL}?q=${encodeURIComponent('Lucía & co')}`);
    expect(r1.request.method).toBe('GET');
    r1.flush({ items: [LUCIA] });
    expect(await p1).toEqual([LUCIA]);

    const p2 = firstValueFrom(api.buscar('   '));
    http.expectOne(URL).flush({ items: [] });
    expect(await p2).toEqual([]);
  });

  it('rechaza respuestas sin los cuatro campos mínimos', async () => {
    const api = TestBed.inject(EstudiantesPersonalApi);
    const p = firstValueFrom(api.buscar('x'));
    http.expectOne(`${URL}?q=x`).flush({ items: [{ ...LUCIA, idEstudiante: 'no-uuid' }] });
    await expectAsync(p).toBeRejected();
  });

  it('registra con nombre y correo recortados y traduce el 409 del Backend', async () => {
    const api = TestBed.inject(EstudiantesPersonalApi);
    const ok = firstValueFrom(api.registrar({ nombre: ' Lucía QA ', correo: ' lucia@example.invalid ' }));
    const post = http.expectOne({ method: 'POST', url: URL });
    expect(post.request.body).toEqual({ nombre: 'Lucía QA', correo: 'lucia@example.invalid' });
    post.flush(LUCIA, { status: 201, statusText: 'Created' });
    expect(await ok).toEqual(LUCIA);

    const ko = firstValueFrom(api.registrar({ nombre: 'Otro', correo: 'lucia@example.invalid' }));
    http
      .expectOne({ method: 'POST', url: URL })
      .flush({ code: 'DUPLICATE_EMAIL' }, { status: 409, statusText: 'Conflict' });
    const fallo = await ko.catch((e: unknown) => e);
    expect(fallo).toBeInstanceOf(FalloAcademico);
    expect((fallo as FalloAcademico).estado).toBe(409);
  });
});

describe('DC-CIERRE-DOCENTE-01 PanelEstudiantesDocente', () => {
  const texto = (f: ComponentFixture<unknown>) => (f.nativeElement as HTMLElement).textContent ?? '';
  const boton = (f: ComponentFixture<unknown>, etiqueta: string) =>
    [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
      b.textContent?.includes(etiqueta),
    ) as HTMLButtonElement | undefined;
  function escribir(f: ComponentFixture<unknown>, selector: string, valor: string): void {
    const campo = (f.nativeElement as HTMLElement).querySelector(selector) as HTMLInputElement;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  }
  function enviar(f: ComponentFixture<unknown>, selector: string): void {
    (f.nativeElement as HTMLElement).querySelector(selector)!.dispatchEvent(new Event('submit'));
    f.detectChanges();
  }
  function montar(
    habilitada = true,
    tipo: EstadoSesionPersonal['tipo'] = 'valida',
  ): ComponentFixture<PanelEstudiantesDocente> {
    configurar([provideCapacidadesDc99({ altaEstudiantes: habilitada })], tipo);
    const f = TestBed.createComponent(PanelEstudiantesDocente);
    f.detectChanges();
    return f;
  }

  it('sin la capacidad del entorno no consulta ni ofrece formularios', () => {
    const f = montar(false);
    expect(texto(f)).toContain('no está habilitada en este entorno');
    expect((f.nativeElement as HTMLElement).querySelector('form')).toBeNull();
    http.expectNone(() => true);
  });

  it('sin sesión de personal no ofrece la gestión', () => {
    const f = montar(true, 'ausente' as EstadoSesionPersonal['tipo']);
    expect(texto(f)).toContain('Inicia sesión como docente');
    expect((f.nativeElement as HTMLElement).querySelector('form')).toBeNull();
  });

  it('busca y muestra nombre, correo y acceso, nunca el identificador', () => {
    const f = montar();
    escribir(f, '[data-prueba="buscar-estudiante"]', 'qa');
    enviar(f, 'form[role="search"]');
    http.expectOne(`${URL}?q=qa`).flush({ items: [LUCIA, { ...MARIO, estado: 'Suspendido' }] });
    f.detectChanges();
    expect(texto(f)).toContain('Lucía QA');
    expect(texto(f)).toContain('mario@example.invalid');
    expect(texto(f)).toContain('Acceso habilitado');
    expect(texto(f)).toContain('Acceso no disponible');
    expect(texto(f)).not.toContain(E1);
    expect(texto(f)).not.toContain(E2);
    // Fuera del modo selección no hay casillas.
    expect((f.nativeElement as HTMLElement).querySelector('input[type="checkbox"]')).toBeNull();
  });

  it('exige al menos 2 caracteres antes de consultar', () => {
    const f = montar();
    escribir(f, '[data-prueba="buscar-estudiante"]', ' a ');
    enviar(f, 'form[role="search"]');
    http.expectNone(() => true);
    expect(texto(f)).toContain('al menos 2 caracteres');
  });

  it('informa cuando no hay coincidencias', () => {
    const f = montar();
    escribir(f, '[data-prueba="buscar-estudiante"]', 'nadie');
    enviar(f, 'form[role="search"]');
    http.expectOne(`${URL}?q=nadie`).flush({ items: [] });
    f.detectChanges();
    expect(texto(f)).toContain('No hay estudiantes que coincidan');
  });

  it('registra un estudiante y lo muestra; un correo repetido se explica sin duplicar', () => {
    const f = montar();
    boton(f, 'Registrar estudiante')!.click();
    f.detectChanges();
    enviar(f, '[data-prueba="alta-estudiante-docente"]');
    expect(texto(f)).toContain('Indica el nombre y un correo válido');
    http.expectNone(() => true);

    escribir(f, 'input[formControlName="nombre"]', 'Lucía QA');
    escribir(f, 'input[formControlName="correo"]', 'lucia@example.invalid');
    enviar(f, '[data-prueba="alta-estudiante-docente"]');
    http.expectOne({ method: 'POST', url: URL }).flush(LUCIA, { status: 201, statusText: 'Created' });
    f.detectChanges();
    expect(texto(f)).toContain('Lucía QA registrado');
    expect(texto(f)).toContain('lucia@example.invalid');

    boton(f, 'Registrar estudiante')!.click();
    f.detectChanges();
    escribir(f, 'input[formControlName="nombre"]', 'Lucía Otra');
    escribir(f, 'input[formControlName="correo"]', 'lucia@example.invalid');
    enviar(f, '[data-prueba="alta-estudiante-docente"]');
    http
      .expectOne({ method: 'POST', url: URL })
      .flush({ code: 'DUPLICATE_EMAIL' }, { status: 409, statusText: 'Conflict' });
    f.detectChanges();
    expect(texto(f)).toMatch(/ya (existe|está registrad)/i);
    expect(texto(f).match(/lucia@example\.invalid/g)?.length).toBe(1);
  });

  it('en modo selección emite los elegidos y excluye a los ya convocados', () => {
    configurar([provideCapacidadesDc99({ altaEstudiantes: true })]);
    const f = TestBed.createComponent(PanelEstudiantesDocente);
    f.componentRef.setInput('seleccionable', true);
    f.componentRef.setInput('excluidos', [E2.toUpperCase()]);
    const emitidos: (readonly EstudiantePersonal[])[] = [];
    f.componentInstance.seleccion.subscribe((l) => emitidos.push(l));
    f.detectChanges();
    escribir(f, '[data-prueba="buscar-estudiante"]', 'qa');
    enviar(f, 'form[role="search"]');
    http.expectOne(`${URL}?q=qa`).flush({ items: [LUCIA, MARIO] });
    f.detectChanges();
    expect(texto(f)).toContain('Ya convocado');
    expect(
      (f.nativeElement as HTMLElement).querySelector('input[aria-label="Elegir a Mario QA"]'),
    ).toBeNull();
    const caja = (f.nativeElement as HTMLElement).querySelector(
      'input[aria-label="Elegir a Lucía QA"]',
    ) as HTMLInputElement;
    caja.checked = true;
    caja.dispatchEvent(new Event('change'));
    f.detectChanges();
    expect(emitidos.at(-1)).toEqual([LUCIA]);
    expect(texto(f)).toContain('Seleccionados: 1');
    f.componentInstance.limpiarSeleccion();
    f.detectChanges();
    expect(emitidos.at(-1)).toEqual([]);
    expect(texto(f)).toContain('Seleccionados: 0');
  });
});
