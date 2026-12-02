import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, Type, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfig } from '../../core/config/api.config';
import { EstadoSesionPersonal } from '../autenticacion/m1-personal.models';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { provideCapacidadesDc99 } from './capacidades-dc99';
import { PanelCasosM3 } from './panel-casos-m3';
import { PanelRubricaM3 } from './panel-rubrica-m3';
import { PanelSesionesM4 } from './panel-sesiones-m4';

/**
 * DC-CIERRE-DOCENTE-01 · Con el listado M3 (`GET /v1/casos`) habilitado, el docente trabaja con sus
 * casos por título: buscar, abrir y elegirlos para programar sesiones sin ver ni copiar UUID.
 */
const B = '/api-prueba';
const C1 = '22222222-2222-4222-8222-222222222222';
const C2 = '88888888-8888-4888-8888-888888888888';
const CASOS = [
  { idCaso: C1, titulo: 'Paciente con disnea', tiempoEstimadoSegundos: 1200, estado: 'PUBLICADO' },
  { idCaso: C2, titulo: 'Dolor torácico', tiempoEstimadoSegundos: 900, estado: 'BORRADOR' },
];

let http: HttpTestingController;
let estado: WritableSignal<EstadoSesionPersonal>;
afterEach(() => http?.verify());

function montar<T>(tipo: Type<T>, listadoCasos = true, tipoInicial = 'valida'): ComponentFixture<T> {
  estado = signal({
    tipo: tipoInicial,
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
      provideRouter([]),
      provideCapacidadesDc99({ listadoCasos }),
      { provide: SesionPersonalM1, useValue: { estado } },
    ],
  });
  http = TestBed.inject(HttpTestingController);
  const f = TestBed.createComponent(tipo);
  f.detectChanges();
  return f;
}

const raiz = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
const texto = (f: ComponentFixture<unknown>) => raiz(f).textContent ?? '';
const boton = (f: ComponentFixture<unknown>, etiqueta: string) =>
  [...raiz(f).querySelectorAll('button')].find((b) => b.textContent?.includes(etiqueta));

describe('DC-CIERRE-DOCENTE-01 casos del docente por título', () => {
  it('casos: lista los casos propios, los filtra por título o estado y no pide UUID', () => {
    const f = montar(PanelCasosM3);
    http.expectOne({ method: 'GET', url: `${B}/v1/casos` }).flush({ items: CASOS });
    f.detectChanges();
    expect(raiz(f).querySelector('input[formControlName="idCaso"]')).toBeNull();
    expect(texto(f)).toContain('Mis casos');
    expect(boton(f, 'Paciente con disnea')).toBeDefined();
    expect(boton(f, 'Dolor torácico')).toBeDefined();

    const buscar = raiz(f).querySelector('[data-prueba="buscar-caso"]') as HTMLInputElement;
    buscar.value = 'disnea';
    buscar.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(boton(f, 'Paciente con disnea')).toBeDefined();
    expect(boton(f, 'Dolor torácico')).toBeUndefined();

    buscar.value = 'borrador';
    buscar.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(boton(f, 'Dolor torácico')).toBeDefined();
    expect(boton(f, 'Paciente con disnea')).toBeUndefined();

    buscar.value = 'inexistente';
    buscar.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(texto(f)).toContain('Ningún caso coincide con «inexistente»');
    expect(texto(f)).not.toContain(C1);
    expect(texto(f)).not.toContain(C2);
  });

  it('casos: tras recargar, carga el listado cuando la sesión queda verificada', () => {
    const f = montar(PanelCasosM3, true, 'consultando-sesion');
    http.expectNone(`${B}/v1/casos`);
    estado.set({ ...estado(), tipo: 'valida' } as EstadoSesionPersonal);
    f.detectChanges();
    http.expectOne(`${B}/v1/casos`).flush({ items: CASOS });
    f.detectChanges();
    expect(boton(f, 'Paciente con disnea')).toBeDefined();
  });

  it('casos: un 403 del listado se explica en lugar de decir que no hay casos', () => {
    const f = montar(PanelCasosM3);
    http
      .expectOne(`${B}/v1/casos`)
      .flush({ code: 'CASE_ACCESS_DENIED' }, { status: 403, statusText: 'Forbidden' });
    f.detectChanges();
    expect(texto(f)).toContain('No fue posible cargar tus casos');
    expect(texto(f)).not.toContain('Todavía no tienes casos propios');
  });

  it('rúbricas: con listado se elige el caso por título, sin UUID', () => {
    const f = montar(PanelRubricaM3);
    http.expectOne(`${B}/v1/casos`).flush({ items: CASOS });
    f.detectChanges();
    expect(raiz(f).querySelector('input[formControlName="idCaso"]')).toBeNull();
    expect(boton(f, 'Paciente con disnea')).toBeDefined();
    expect(boton(f, 'Cargar rúbrica')).toBeUndefined();
  });

  it('casos: sin listado en el servidor conserva la consulta por identificador', () => {
    const f = montar(PanelCasosM3, false);
    http.expectNone(`${B}/v1/casos`);
    expect(raiz(f).querySelector('input[formControlName="idCaso"]')).not.toBeNull();
    expect(raiz(f).querySelector('[data-prueba="buscar-caso"]')).toBeNull();
  });

  it('sesiones: carga los casos y solo ofrece los publicados, por título', async () => {
    const f = montar(PanelSesionesM4);
    (raiz(f).querySelector('[data-prueba="vista-programar"]') as HTMLButtonElement).click();
    f.detectChanges();
    await Promise.resolve();
    http.expectOne({ method: 'GET', url: `${B}/v1/casos` }).flush({ items: CASOS });
    f.detectChanges();
    const publicados = raiz(f).querySelector('[data-prueba="casos-publicados"]')!;
    expect(publicados.textContent).toContain('Paciente con disnea');
    expect(publicados.textContent).not.toContain('Dolor torácico');
    expect(raiz(f).querySelector('[data-prueba="casos-no-publicados"]')?.textContent).toContain(
      'Dolor torácico · BORRADOR',
    );
    expect(raiz(f).querySelector('input[formControlName="casoId"]')).toBeNull();
    boton(f, 'Paciente con disnea')!.click();
    f.detectChanges();
    expect(raiz(f).querySelector('[data-prueba="caso-elegido"]')?.textContent).toContain(
      'Paciente con disnea',
    );
    expect(texto(f)).not.toContain(C1);
  });

  it('sesiones: sin casos publicados explica cómo continuar y permite actualizar', async () => {
    const f = montar(PanelSesionesM4);
    (raiz(f).querySelector('[data-prueba="vista-programar"]') as HTMLButtonElement).click();
    f.detectChanges();
    await Promise.resolve();
    http.expectOne(`${B}/v1/casos`).flush({ items: [CASOS[1]] });
    f.detectChanges();
    expect(raiz(f).querySelector('[data-prueba="sin-casos-publicados"]')).not.toBeNull();
    boton(f, 'Actualizar casos')!.click();
    http.expectOne(`${B}/v1/casos`).flush({ items: CASOS });
    f.detectChanges();
    expect(raiz(f).querySelector('[data-prueba="casos-publicados"]')?.textContent).toContain(
      'Paciente con disnea',
    );
  });

  it('sesiones: un fallo del listado se muestra sin inventar casos', async () => {
    const f = montar(PanelSesionesM4);
    (raiz(f).querySelector('[data-prueba="vista-programar"]') as HTMLButtonElement).click();
    f.detectChanges();
    await Promise.resolve();
    http
      .expectOne(`${B}/v1/casos`)
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    f.detectChanges();
    expect(texto(f)).toContain('No se pudieron cargar tus casos');
    expect(raiz(f).querySelector('[data-prueba="casos-publicados"]')).toBeNull();
  });
});
