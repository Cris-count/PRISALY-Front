import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfig } from '../../core/config/api.config';
import { CabeceraModulo } from '../dashboard/cabecera-modulo';
import { EstadoSesionPersonal } from '../autenticacion/m1-personal.models';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { provideCapacidadesDc99 } from './capacidades-dc99';
import { PanelSesionesM4 } from './panel-sesiones-m4';

/** DC-UX-LIVING-MASTER-01 (V6): cabecera común y programación de sesiones. Dobles HTTP con la forma de M4. */
const B = '/api-prueba';

function configurar(): HttpTestingController {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideApiConfig(B),
      provideRouter([]),
      provideCapacidadesDc99({ listadoCasos: false }),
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
              permisos: ['GESTIONAR_SESION'],
              authPrototype: 'TD-M1-AUTH-PROVISIONAL',
            },
          } as EstadoSesionPersonal),
        },
      },
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('V6 CabeceraModulo', () => {
  it('presenta ceja, título, descripción y regreso al inicio con el patrón Living', () => {
    configurar();
    const f = TestBed.createComponent(CabeceraModulo);
    f.componentRef.setInput('titulo', 'Sesiones');
    f.componentRef.setInput('descripcion', 'Programa sesiones.');
    f.detectChanges();
    const raiz = f.nativeElement as HTMLElement;
    expect(raiz.classList).toContain('lx-modulo-cabecera');
    expect(raiz.classList).toContain('lx-superficie-institucional');
    expect(raiz.querySelector('h1')?.textContent).toBe('Sesiones');
    expect(raiz.querySelector('.lx-modulo-ceja')?.textContent).toBe('Espacio docente');
    expect(raiz.querySelector('a.regreso')?.getAttribute('href')).toBe('/dashboard');
    expect(raiz.querySelector('.icono-modulo')).toBeNull();
  });
});

describe('V6 PanelSesionesM4 · programación', () => {
  let http: HttpTestingController;
  afterEach(() => http.verify());

  it('separa la ventana de disponibilidad del tiempo máximo por estudiante', () => {
    http = configurar();
    const f: ComponentFixture<PanelSesionesM4> = TestBed.createComponent(PanelSesionesM4);
    f.detectChanges();
    (f.nativeElement.querySelector('[data-prueba="vista-programar"]') as HTMLButtonElement).click();
    f.detectChanges();
    const grupos = [
      ...(f.nativeElement as HTMLElement).querySelectorAll<HTMLFieldSetElement>(
        'fieldset.grupo-programacion',
      ),
    ];
    expect(grupos.map((g) => g.querySelector('legend')?.textContent?.trim())).toEqual([
      '2. Ventana de disponibilidad',
      '3. Tiempo máximo de participación',
    ]);
    expect(grupos[0].querySelector('[formControlName="fechaInicio"]')).not.toBeNull();
    expect(grupos[0].querySelector('[formControlName="fechaFin"]')).not.toBeNull();
    expect(grupos[1].querySelector('[formControlName="minutosMaximos"]')).not.toBeNull();
  });
});
