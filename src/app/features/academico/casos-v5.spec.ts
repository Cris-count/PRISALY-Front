import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfig } from '../../core/config/api.config';
import { EstadoSesionPersonal } from '../autenticacion/m1-personal.models';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { provideCapacidadesDc99 } from './capacidades-dc99';
import { PanelCasosM3 } from './panel-casos-m3';

/** DC-UX-LIVING-MASTER-01 (V5): listado de casos en tarjetas con filtros por estado. Dobles HTTP de M3. */
const B = '/api-prueba';
const CASOS = [
  {
    idCaso: '22222222-2222-4222-8222-222222222222',
    titulo: 'Conflicto en el aula',
    tiempoEstimadoSegundos: 1200,
    estado: 'PUBLICADO',
  },
  {
    idCaso: '88888888-8888-4888-8888-888888888888',
    titulo: 'Rumor en la oficina',
    tiempoEstimadoSegundos: 900,
    estado: 'BORRADOR',
  },
  {
    idCaso: '99999999-9999-4999-8999-999999999999',
    titulo: 'Asamblea vecinal',
    tiempoEstimadoSegundos: 600,
    estado: 'ARCHIVADO',
  },
];

describe('V5 PanelCasosM3 · listado en tarjetas', () => {
  let http: HttpTestingController;
  afterEach(() => http.verify());

  function montar(): ComponentFixture<PanelCasosM3> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfig(B),
        provideRouter([]),
        provideCapacidadesDc99({ listadoCasos: true }),
        {
          provide: SesionPersonalM1,
          useValue: {
            estado: signal({
              tipo: 'valida',
              identidad: {
                userId: '11111111-1111-4111-8111-111111111111',
                correo: 'docente@example.invalid',
                nombre: 'Docente QA',
                rol: 'DOCENTE',
                permisos: ['CONSULTAR_CASO', 'CREAR_CASO'],
                authPrototype: 'TD-M1-AUTH-PROVISIONAL',
              },
            } as EstadoSesionPersonal),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(PanelCasosM3);
    f.detectChanges();
    return f;
  }
  const raiz = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const tarjetas = (f: ComponentFixture<unknown>) => [
    ...raiz(f).querySelectorAll<HTMLButtonElement>('.lista-casos .lx-caso'),
  ];

  it('cada caso es una tarjeta con su título y su estado legible, sin UUID', () => {
    const f = montar();
    http.expectOne(`${B}/v1/casos`).flush({ items: CASOS });
    f.detectChanges();
    expect(tarjetas(f).length).toBe(3);
    const porTitulo = Object.fromEntries(
      tarjetas(f).map((t) => [t.querySelector('strong')?.textContent, t]),
    );
    expect(Object.keys(porTitulo).sort()).toEqual(CASOS.map((c) => c.titulo).sort());
    const insignia = (titulo: string) => porTitulo[titulo].querySelector('.lx-insignia')!;
    expect(insignia('Conflicto en el aula').textContent?.trim()).toBe('Publicado');
    expect(insignia('Rumor en la oficina').textContent?.trim()).toBe('Borrador');
    expect(insignia('Asamblea vecinal').textContent?.trim()).toBe('Archivado');
    expect(insignia('Rumor en la oficina').className).toContain('lx-insignia--advertencia');
    expect(insignia('Conflicto en el aula').className).toContain('lx-insignia--exito');
    expect(raiz(f).textContent).not.toContain(CASOS[0].idCaso);
  });

  it('filtra por estado de publicación sin nuevas consultas', () => {
    const f = montar();
    http.expectOne(`${B}/v1/casos`).flush({ items: CASOS });
    f.detectChanges();
    const filtros = [...raiz(f).querySelectorAll<HTMLButtonElement>('.filtro-estado button')];
    expect(filtros.map((b) => b.textContent?.trim())).toEqual([
      'Todos',
      'Borradores',
      'Publicados',
      'Archivados',
    ]);
    filtros[1].click();
    f.detectChanges();
    expect(filtros[1].getAttribute('aria-pressed')).toBe('true');
    expect(tarjetas(f).map((t) => t.querySelector('strong')?.textContent)).toEqual([
      'Rumor en la oficina',
    ]);
    filtros[3].click();
    f.detectChanges();
    expect(tarjetas(f).length).toBe(1);
    http.expectNone(() => true);
  });

  it('«Crear caso» queda plegado si ya hay casos y abierto si no hay ninguno', () => {
    const f = montar();
    const crear = raiz(f).querySelector<HTMLDetailsElement>('details.crear-caso')!;
    http.expectOne(`${B}/v1/casos`).flush({ items: [] });
    f.detectChanges();
    expect(crear.open).toBeTrue();
    // El formulario de creación sigue siendo el primero del panel.
    expect(raiz(f).querySelector('form')?.closest('details')).toBe(crear);
  });

  it('con casos, el formulario de creación está plegado tras la acción «Crear caso»', () => {
    const f = montar();
    http.expectOne(`${B}/v1/casos`).flush({ items: CASOS });
    f.detectChanges();
    const crear = raiz(f).querySelector<HTMLDetailsElement>('details.crear-caso')!;
    expect(crear.open).toBeFalse();
    expect(crear.querySelector('summary')?.textContent?.trim()).toBe('Crear caso');
  });
});
