import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { provideApiConfig } from '../../core/config/api.config';
import {
  MAPEO_RUTAS_PERSONAL,
  MAPEO_RUTAS_PERSONAL_OFICIAL,
} from '../autenticacion/m1-mapeo-rutas';
import { mapeoConHabilitacionQa } from '../autenticacion/habilitacion-qa-navegacion';
import { environment as entornoQaNavegacion } from '../../../environments/environment.qa-navegacion';
import {
  M1_PERSONAL_LOCAL,
  personalM1Interceptor,
  provideM1PersonalLocal,
} from '../autenticacion/m1-personal-http';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { DashboardLayout } from './dashboard-layout';
import { configuracionFueraDeNavegacion } from './navegacion-rol';

/** DC-UX-LIVING-02 (V3): estructura global — menú lateral, encabezado, tarjeta de usuario y cierre. */
describe('PRISALY Living Experience — estructura V3', () => {
  let http: HttpTestingController;

  function montar(rol: string, nombre: string, permisos: string[] = []) {
    TestBed.configureTestingModule({
      imports: [DashboardLayout],
      providers: [
        provideRouter([]),
        provideApiConfig('/api-prueba'),
        provideM1PersonalLocal(),
        provideHttpClient(withInterceptors([personalM1Interceptor])),
        provideHttpClientTesting(),
        {
          provide: MAPEO_RUTAS_PERSONAL,
          useValue: mapeoConHabilitacionQa(MAPEO_RUTAS_PERSONAL_OFICIAL, entornoQaNavegacion),
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const respuesta = {
      accessToken: 'token-prueba',
      tokenType: 'Bearer',
      userId: 'u-prueba',
      correo: 'cuenta@example.invalid',
      nombre,
      rol,
      permisos,
      authPrototype: 'TD-M1-AUTH-PROVISIONAL',
    };
    TestBed.inject(SesionPersonalM1)
      .autenticar({ correo: respuesta.correo, password: 'solo-prueba' })
      .subscribe();
    http.expectOne('/api-prueba/v1/personal/autenticar').flush(respuesta);
    http.expectOne('/api-prueba/v1/personal/me').flush({ ...respuesta, accessToken: null });
    const fixture = TestBed.createComponent(DashboardLayout);
    fixture.detectChanges();
    return { fixture, raiz: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => http.verify());

  it('la tarjeta de usuario muestra avatar, nombre real y rol, y enlaza a «Mi perfil»', () => {
    const { raiz } = montar('ADMINISTRADOR', 'Administrador QA DC106');
    const tarjeta = raiz.querySelector<HTMLAnchorElement>('[data-prueba="tarjeta-usuario"]')!;
    expect(tarjeta.getAttribute('href')).toBe('/dashboard/perfil');
    expect(tarjeta.querySelector('app-avatar')?.textContent?.trim()).toBe('AD');
    expect(tarjeta.textContent).toContain('Administrador QA DC106');
    expect(tarjeta.querySelector('small')?.textContent).toBe('Administración');
    expect(tarjeta.getAttribute('aria-label')).toBe(
      'Mi perfil: Administrador QA DC106, Administración',
    );
    // Un único acceso a «Mi perfil» en el encabezado (la tarjeta); sin insignias de entorno.
    expect(raiz.querySelectorAll('.superior a[href="/dashboard/perfil"]').length).toBe(1);
    expect(raiz.querySelector('.insignia, .enlace-perfil')).toBeNull();
  });

  it('el rol visible sale del rol exacto de /me (nunca del nombre)', () => {
    const { raiz } = montar('DOCENTE', 'Administradora Pérez');
    expect(raiz.querySelector('[data-prueba="tarjeta-usuario"] small')?.textContent).toBe(
      'Docente',
    );
    TestBed.resetTestingModule();
    const otro = montar('DocenteBruno', 'Docente de prueba', ['CONSULTAR_CASO']);
    expect(otro.raiz.querySelector('[data-prueba="tarjeta-usuario"] small')?.textContent).toBe(
      'Personal académico',
    );
  });

  it('no muestra referencias técnicas de QA ni del servidor en la estructura', () => {
    const { raiz } = montar('ADMINISTRADOR', 'Administrador QA DC106');
    const texto = raiz.textContent ?? '';
    for (const prohibido of [
      'QA DE PERSONAL',
      'Entorno local de pruebas',
      'Entorno QA local',
      'Las operaciones las autoriza el servidor',
      'Demostración · No disponible',
    ])
      expect(texto).withContext(prohibido).not.toContain(prohibido);
  });

  it('el administrador no ve «Configuración» en el menú lateral', () => {
    const { raiz } = montar('ADMINISTRADOR', 'Administrador QA DC106');
    const enlaces = Array.from(raiz.querySelectorAll('aside nav a'), (a) => a.getAttribute('href'));
    expect(enlaces).toEqual(['/dashboard', '/dashboard/usuarios-docentes', '/dashboard/perfil']);
    expect(raiz.querySelector('a[href="/dashboard/configuracion"]')).toBeNull();
  });

  it('«Cerrar sesión»: nombre exacto, icono y estado ocupado durante el cierre', () => {
    const { fixture, raiz } = montar('DOCENTE', 'Docente QA', ['CONSULTAR_CASO']);
    const boton = raiz.querySelector<HTMLButtonElement>('[data-prueba="cerrar-sesion"]')!;
    expect(boton.textContent?.trim()).toBe('Cerrar sesión');
    expect(boton.getAttribute('aria-label')).toBe('Cerrar sesión');
    expect(boton.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(boton.classList).toContain('lx-boton');
    boton.click();
    fixture.detectChanges();
    expect(boton.disabled).toBeTrue();
    expect(boton.getAttribute('aria-busy')).toBe('true');
    http
      .expectOne('/api-prueba/v1/personal/cerrar-sesion')
      .flush(null, { status: 204, statusText: 'No Content' });
  });

  it('el menú móvil se abre, se nombra y se cierra con Escape devolviendo el foco', () => {
    const { fixture, raiz } = montar('DOCENTE', 'Docente QA', ['CONSULTAR_CASO']);
    const abrir = raiz.querySelector<HTMLButtonElement>('.abrir-menu')!;
    expect(abrir.getAttribute('aria-label')).toBe('Abrir menú');
    abrir.click();
    fixture.detectChanges();
    expect(raiz.querySelector('.lateral--abierta')).not.toBeNull();
    expect(abrir.getAttribute('aria-expanded')).toBe('true');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(raiz.querySelector('.lateral--abierta')).toBeNull();
    expect(document.activeElement).toBe(abrir);
  });
});

describe('DC-UX-LIVING-02 (V3) acceso directo a Configuración', () => {
  function decidir(qaPersonal: boolean): boolean | UrlTree {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: M1_PERSONAL_LOCAL, useValue: qaPersonal }],
    });
    return TestBed.runInInjectionContext(
      () => configuracionFueraDeNavegacion({} as never, {} as never) as boolean | UrlTree,
    );
  }

  it('con sesión de personal, la URL directa vuelve a Inicio', () => {
    const r = decidir(true);
    expect(r instanceof UrlTree).toBeTrue();
    expect(TestBed.inject(Router).serializeUrl(r as UrlTree)).toBe('/dashboard');
  });

  it('el entorno de demostración conserva su vista estática', () => {
    expect(decidir(false)).toBeTrue();
  });
});
