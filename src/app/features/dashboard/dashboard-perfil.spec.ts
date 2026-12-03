import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { M1_PERSONAL_LOCAL } from '../autenticacion/m1-personal-http';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { capacidadesDe, DashboardPerfil } from './dashboard-perfil';

/** DC-FE-60: «Mi perfil» muestra la identidad de `/me` y capacidades legibles, sin códigos. */
function montar(estado: unknown) {
  const actualizar = jasmine.createSpy('actualizarIdentidad').and.returnValue(of('vigente'));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: M1_PERSONAL_LOCAL, useValue: true },
      {
        provide: SesionPersonalM1,
        useValue: { estado: signal(estado), actualizarIdentidad: actualizar },
      },
    ],
  });
  const f = TestBed.createComponent(DashboardPerfil);
  f.detectChanges();
  return { f, raiz: f.nativeElement as HTMLElement, actualizar };
}
const valida = (rol: string, permisos: string[]) => ({
  tipo: 'valida',
  identidad: { userId: 'u', nombre: 'Docente QA', correo: 'd@x.test', rol, permisos },
});

describe('DC-FE-60 Mi perfil', () => {
  it('distingue lectura, creación, edición y publicación', () => {
    expect(capacidadesDe(['CONSULTAR_CASO', 'PUBLICAR_CASO'])).toEqual([
      'Lectura de casos académicos',
      'Publicación de casos',
    ]);
    expect(capacidadesDe(['DESCONOCIDO'])).toEqual([]);
  });

  it('docente: datos del servidor, capacidades legibles y sin códigos internos', () => {
    const { raiz } = montar(
      valida('DocenteBruno', [
        'CONSULTAR_CASO',
        'CREAR_CASO',
        'MODIFICAR_CASO',
        'GESTIONAR_SESION',
      ]),
    );
    expect(raiz.querySelector('[data-prueba="perfil-servidor"]')).not.toBeNull();
    expect(raiz.querySelector('[data-prueba="perfil-nombre"]')?.textContent).toBe('Docente QA');
    expect(raiz.querySelector('[data-prueba="perfil-rol"]')?.textContent?.trim()).toBe(
      'Personal académico',
    );
    const lista = raiz.querySelector('[data-prueba="perfil-capacidades"]')!.textContent!;
    expect(lista).toContain('Creación de casos académicos');
    expect(lista).not.toContain('Publicación de casos');
    expect(raiz.textContent).not.toMatch(/CONSULTAR_CASO|GESTIONAR_SESION|DocenteBruno/);
  });

  it('administrador: perfil de administración', () => {
    const { raiz } = montar(valida('ADMINISTRADOR', []));
    expect(raiz.querySelector('[data-prueba="perfil-rol"]')?.textContent?.trim()).toBe(
      'Administración',
    );
    expect(raiz.textContent).toContain('Gestión de docentes');
  });

  it('sin sesión válida no muestra datos de cuenta', () => {
    const { raiz } = montar({ tipo: 'expirada' });
    expect(raiz.querySelector('[data-prueba="perfil-nombre"]')).toBeNull();
    expect(raiz.textContent).toContain('Inicia sesión');
  });

  it('actualiza la identidad automáticamente al entrar, sin botón manual', () => {
    const { raiz, actualizar } = montar(valida('DocenteBruno', ['CONSULTAR_CASO']));
    // DC-UX-LIVING-02 (V3): consulta forzada de /me al abrir «Mi perfil».
    expect(actualizar).toHaveBeenCalledOnceWith(true);
    expect(raiz.textContent).not.toContain('Actualizar desde el servidor');
    expect(raiz.querySelector('[data-prueba="perfil-reintentar"]')).toBeNull();
    expect(raiz.querySelector('app-avatar')?.textContent?.trim()).toBe('DQ');
    expect(raiz.textContent).toContain('Sesión activa');
    expect(raiz.textContent).toContain('d@x.test');
  });

  it('si la consulta falla ofrece una recuperación comprensible y reintenta', () => {
    const { f, raiz, actualizar } = montar(valida('DOCENTE', ['CONSULTAR_CASO']));
    expect(raiz.querySelector('[data-prueba="perfil-rol"]')?.textContent?.trim()).toBe('Docente');
    actualizar.and.returnValue(of('no-disponible'));
    actualizar.calls.reset();
    // Simula una consulta fallida al entrar.
    (f.componentInstance as unknown as { actualizar(): void }).actualizar();
    f.detectChanges();
    const aviso = raiz.querySelector('app-aviso')!;
    expect(aviso.textContent).toContain('No pudimos actualizar tus datos');
    expect(aviso.textContent).not.toMatch(/HTTP|\b5\d\d\b|servidor/);
    actualizar.and.returnValue(of('vigente'));
    raiz.querySelector<HTMLButtonElement>('[data-prueba="perfil-reintentar"]')!.click();
    f.detectChanges();
    expect(actualizar).toHaveBeenCalledTimes(2);
    expect(raiz.querySelector('app-aviso')).toBeNull();
  });
});
