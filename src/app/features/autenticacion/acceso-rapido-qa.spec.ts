import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideApiConfig } from '../../core/config/api.config';
import { AccesoRapidoQa } from './acceso-rapido-qa';
import { CredencialPersonalMemoria } from './m1-personal-memoria';

/**
 * DC-106 / DC-UX-LIVING-02 (V3). La selección de rol se retiró (`/acceso` → `/login`); el atajo de QA
 * local se conserva como componente propio y sigue sin atajos de autenticación en el cliente.
 */
describe('DC-106 acceso rápido QA sin atajos de autenticación', () => {
  function montar() {
    TestBed.configureTestingModule({
      imports: [AccesoRapidoQa],
      providers: [
        provideRouter([]),
        provideApiConfig('/api-prueba'),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const f = TestBed.createComponent(AccesoRapidoQa);
    f.detectChanges();
    return { f, raiz: f.nativeElement as HTMLElement, http: TestBed.inject(HttpTestingController) };
  }

  it('no autentica al mostrarse ni ofrece credenciales o rutas demo', () => {
    const { raiz, http } = montar();
    expect(raiz.querySelector('input, a')).toBeNull();
    expect(
      Array.from(raiz.querySelectorAll('button'), (b) => b.getAttribute('data-prueba')),
    ).toEqual(['qa-administrador', 'qa-docente', 'qa-estudiante']);
    expect(raiz.textContent).not.toMatch(/entorno local|QA local/i);
    http.expectNone(() => true);
    http.verify();
  });

  it('usa el login oficial del servidor y solo guarda el token que este emite', () => {
    const { f, raiz, http } = montar();
    const navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const guardar = spyOn(TestBed.inject(CredencialPersonalMemoria), 'guardar');
    raiz.querySelector<HTMLButtonElement>('[data-prueba="qa-docente"]')!.click();
    f.detectChanges();
    expect(
      raiz.querySelector<HTMLButtonElement>('[data-prueba="qa-docente"]')!.textContent,
    ).toContain('Ingresando');
    const peticion = http.expectOne('/api-prueba/v1/qa/acceso-rapido/personal/docente');
    expect(peticion.request.method).toBe('POST');
    peticion.flush({ accessToken: 'emitido-por-servidor' });
    expect(guardar).toHaveBeenCalledOnceWith('emitido-por-servidor');
    expect(navegar).toHaveBeenCalledOnceWith(['/dashboard']);
    http.verify();
  });

  it('un fallo se explica sin detalles técnicos y permite intentarlo de nuevo', () => {
    const { f, raiz, http } = montar();
    raiz.querySelector<HTMLButtonElement>('[data-prueba="qa-administrador"]')!.click();
    http
      .expectOne('/api-prueba/v1/qa/acceso-rapido/personal/administrador')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    f.detectChanges();
    expect(raiz.querySelector('[data-prueba="qa-error"]')?.textContent).toContain(
      'no está configurada',
    );
    expect(
      raiz.querySelector<HTMLButtonElement>('[data-prueba="qa-administrador"]')!.disabled,
    ).toBeFalse();
    http.verify();
  });
});
